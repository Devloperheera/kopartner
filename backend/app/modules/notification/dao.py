"""Notification DAO — DB queries."""
from typing import Optional, Sequence

from sqlalchemy import select, update, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.notification.models import Notification, NotificationLog


class NotificationDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> Notification:
        notif = Notification(**kwargs)
        self.db.add(notif)
        await self.db.flush()
        await self.db.refresh(notif)
        return notif

    async def get_by_id(self, notif_id: str) -> Optional[Notification]:
        result = await self.db.execute(
            select(Notification).where(Notification.id == notif_id)
        )
        return result.scalar_one_or_none()

    async def list_for_user(
        self, user_id: str, is_read: Optional[bool] = None, offset: int = 0, limit: int = 20
    ) -> Sequence[Notification]:
        q = select(Notification).where(Notification.user_id == user_id)
        if is_read is not None:
            q = q.where(Notification.is_read == is_read)
        q = q.order_by(Notification.created_at.desc()).offset(offset).limit(limit)
        result = await self.db.execute(q)
        return result.scalars().all()

    async def count_for_user(self, user_id: str, is_read: Optional[bool] = None) -> int:
        q = select(func.count()).select_from(Notification).where(Notification.user_id == user_id)
        if is_read is not None:
            q = q.where(Notification.is_read == is_read)
        result = await self.db.execute(q)
        return result.scalar_one()

    async def unread_count(self, user_id: str) -> int:
        return await self.count_for_user(user_id, is_read=False)

    async def mark_read(self, notif_id: str) -> None:
        await self.db.execute(
            update(Notification).where(Notification.id == notif_id).values(is_read=True)
        )

    async def mark_all_read(self, user_id: str) -> int:
        result = await self.db.execute(
            update(Notification)
            .where(and_(Notification.user_id == user_id, Notification.is_read == False))
            .values(is_read=True)
        )
        return result.rowcount


class NotificationLogDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> NotificationLog:
        log = NotificationLog(**kwargs)
        self.db.add(log)
        await self.db.flush()
        await self.db.refresh(log)
        return log
