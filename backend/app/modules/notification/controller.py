"""Notification controller."""
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success
from app.core.exceptions import NotFoundError
from app.modules.auth.models import User
from app.modules.notification.service import NotificationService
from app.modules.notification.schemas import NotificationOut


class NotificationController:
    def __init__(self, db: AsyncSession):
        self.service = NotificationService(db)

    async def list_notifications(self, current_user: User, is_read: Optional[bool], page: int, page_size: int):
        data = await self.service.list_notifications(current_user.id, is_read, page, page_size)
        return success(data={
            "notifications": [NotificationOut.model_validate(n).model_dump() for n in data["notifications"]],
            "unread_count": data["unread_count"],
            "total": data["total"],
            "page": data["page"],
            "page_size": data["page_size"],
        })

    async def get_unread_count(self, current_user: User):
        count = await self.service.get_unread_count(current_user.id)
        return success(data={"unread_count": count})

    async def mark_read(self, current_user: User, notif_id: str):
        ok = await self.service.mark_read(current_user.id, notif_id)
        if not ok:
            raise NotFoundError("Notification not found", error_code="NOTIFICATION_NOT_FOUND")
        return success(message="Notification marked as read")

    async def mark_all_read(self, current_user: User):
        count = await self.service.mark_all_read(current_user.id)
        return success(message=f"All notifications marked as read", data={"count": count})
