"""Booking/services DAO."""
from datetime import datetime
from typing import Optional, Sequence

from sqlalchemy import select, update, func, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.services.models import Booking, BookingStatus, ServiceCatalog


class BookingDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> Booking:
        booking = Booking(**kwargs)
        self.db.add(booking)
        await self.db.flush()
        await self.db.refresh(booking)
        return booking

    async def get_by_id(self, booking_id: str) -> Optional[Booking]:
        result = await self.db.execute(select(Booking).where(Booking.id == booking_id))
        return result.scalar_one_or_none()

    async def update(self, booking_id: str, **kwargs) -> Optional[Booking]:
        await self.db.execute(
            update(Booking).where(Booking.id == booking_id).values(**kwargs)
        )
        return await self.get_by_id(booking_id)

    async def list_for_user(
        self,
        user_id: str,
        role: Optional[str] = None,
        statuses: Optional[list[str]] = None,
        offset: int = 0,
        limit: int = 20,
    ) -> Sequence[Booking]:
        if role == "client":
            q = select(Booking).where(Booking.client_id == user_id)
        elif role == "kopartner":
            q = select(Booking).where(Booking.kopartner_id == user_id)
        else:
            q = select(Booking).where(
                or_(Booking.client_id == user_id, Booking.kopartner_id == user_id)
            )

        if statuses:
            q = q.where(Booking.status.in_(statuses))

        q = q.order_by(Booking.created_at.desc()).offset(offset).limit(limit)
        result = await self.db.execute(q)
        return result.scalars().all()

    async def count_for_user(
        self, user_id: str, role: Optional[str] = None, statuses: Optional[list[str]] = None
    ) -> int:
        if role == "client":
            q = select(func.count()).select_from(Booking).where(Booking.client_id == user_id)
        elif role == "kopartner":
            q = select(func.count()).select_from(Booking).where(Booking.kopartner_id == user_id)
        else:
            q = select(func.count()).select_from(Booking).where(
                or_(Booking.client_id == user_id, Booking.kopartner_id == user_id)
            )

        if statuses:
            q = q.where(Booking.status.in_(statuses))

        result = await self.db.execute(q)
        return result.scalar_one()

    async def get_avg_rating(self, kopartner_id: str) -> tuple[float, int]:
        """Returns (avg_rating, total_reviews) for a KoPartner."""
        result = await self.db.execute(
            select(
                func.avg(Booking.rating),
                func.count(Booking.rating),
            ).where(
                and_(Booking.kopartner_id == kopartner_id, Booking.rating.isnot(None))
            )
        )
        row = result.one()
        avg = float(row[0]) if row[0] else 0.0
        count = row[1] or 0
        return round(avg, 2), count


class ServiceCatalogDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active(self) -> Sequence[ServiceCatalog]:
        result = await self.db.execute(
            select(ServiceCatalog)
            .where(ServiceCatalog.is_active == True)
            .order_by(ServiceCatalog.display_order)
        )
        return result.scalars().all()

    async def get_by_key(self, key: str) -> Optional[ServiceCatalog]:
        result = await self.db.execute(
            select(ServiceCatalog).where(
                and_(ServiceCatalog.key == key, ServiceCatalog.is_active == True)
            )
        )
        return result.scalar_one_or_none()
