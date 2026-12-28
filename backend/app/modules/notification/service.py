"""
NotificationService — single interface for sending notifications.
Other modules call this to notify users.
"""
import asyncio
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.logger import get_logger
from app.core.websocket import ws_manager
from app.modules.notification.dao import NotificationDAO, NotificationLogDAO
from app.modules.notification.models import (
    NotificationType, NotificationChannel, DeliveryStatus,
)
from app.modules.notification.channels.sms import send_sms
from app.modules.notification.channels.email import send_email, build_html_email

logger = get_logger(__name__)


class NotificationService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.notif_dao = NotificationDAO(db)
        self.log_dao = NotificationLogDAO(db)

    async def send(
        self,
        user_id: str,
        type: str,
        title: str,
        body: str = None,
        link: str = None,
        metadata: dict = None,
        channels: list[str] = None,
        recipient_phone: str = None,
        recipient_email: str = None,
    ) -> Optional[str]:
        """
        Send a notification:
        1. Always create in-app notification
        2. If channels specified, deliver via SMS/email (fire-and-forget)
        3. Log all delivery attempts

        Returns the notification ID.
        """
        # 1. Create in-app notification
        notif_type = type if isinstance(type, NotificationType) else NotificationType(type)
        notif = await self.notif_dao.create(
            user_id=user_id,
            title=title,
            body=body,
            type=notif_type,
            link=link,
            extra_data=metadata,
        )
        await self.db.flush()

        logger.info("notification_created", user_id=user_id, type=type, notif_id=notif.id)

        # 2. Push via WebSocket (real-time)
        asyncio.create_task(
            ws_manager.send_to_user(user_id, "notification", {
                "id": notif.id,
                "title": title,
                "body": body,
                "type": type if isinstance(type, str) else type.value,
                "link": link,
                "is_read": False,
                "extra_data": metadata,
                "created_at": notif.created_at.isoformat() if notif.created_at else None,
            })
        )

        # 3. Deliver via channels (fire-and-forget)
        if channels:
            # Run deliveries in background — don't block the caller
            asyncio.create_task(
                self._deliver(
                    notif_id=notif.id,
                    user_id=user_id,
                    type=type,
                    title=title,
                    body=body or title,
                    channels=channels,
                    recipient_phone=recipient_phone,
                    recipient_email=recipient_email,
                )
            )

        return notif.id

    async def _deliver(
        self,
        notif_id: str,
        user_id: str,
        type: str,
        title: str,
        body: str,
        channels: list[str],
        recipient_phone: str = None,
        recipient_email: str = None,
    ) -> None:
        """Background delivery — logs success/failure for each channel."""
        for channel in channels:
            success = False
            error_msg = ""

            try:
                if channel == "sms" and recipient_phone:
                    sms_message = f"KoPartner: {body}"
                    success, error_msg = await send_sms(recipient_phone, sms_message)

                elif channel == "email" and recipient_email:
                    html = build_html_email(title, f"<p>{body}</p>")
                    subject = f"KoPartner — {title}"
                    success, error_msg = await send_email(recipient_email, subject, html)

                else:
                    error_msg = f"Missing recipient for channel {channel}"

            except Exception as e:
                error_msg = str(e)
                logger.error("notification_delivery_error", channel=channel, user_id=user_id, exc_info=True)

            # 3. Log delivery attempt
            try:
                # Need a fresh session for background task logging
                from app.core.database import AsyncSessionLocal
                async with AsyncSessionLocal() as log_db:
                    log_dao = NotificationLogDAO(log_db)
                    await log_dao.create(
                        notification_id=notif_id,
                        user_id=user_id,
                        channel=NotificationChannel(channel),
                        type=type,
                        recipient=recipient_phone if channel == "sms" else (recipient_email or ""),
                        status=DeliveryStatus.sent if success else DeliveryStatus.failed,
                        error=error_msg if not success else None,
                        payload={"title": title, "body": body},
                    )
                    await log_db.commit()
            except Exception:
                logger.error("notification_log_failed", channel=channel, user_id=user_id, exc_info=True)

            if success:
                logger.info("notification_delivered", channel=channel, user_id=user_id, type=type)
            else:
                logger.warning("notification_delivery_failed", channel=channel, user_id=user_id, error=error_msg)

    # ── User-facing methods ───────────────────────────────────────────────────

    async def list_notifications(self, user_id: str, is_read: Optional[bool], page: int, page_size: int):
        offset = (page - 1) * page_size
        notifications = await self.notif_dao.list_for_user(user_id, is_read, offset, page_size)
        total = await self.notif_dao.count_for_user(user_id, is_read)
        unread = await self.notif_dao.unread_count(user_id)
        return {
            "notifications": list(notifications),
            "unread_count": unread,
            "total": total,
            "page": page,
            "page_size": page_size,
        }

    async def get_unread_count(self, user_id: str) -> int:
        return await self.notif_dao.unread_count(user_id)

    async def mark_read(self, user_id: str, notif_id: str) -> bool:
        notif = await self.notif_dao.get_by_id(notif_id)
        if not notif or notif.user_id != user_id:
            return False
        await self.notif_dao.mark_read(notif_id)
        return True

    async def mark_all_read(self, user_id: str) -> int:
        return await self.notif_dao.mark_all_read(user_id)
