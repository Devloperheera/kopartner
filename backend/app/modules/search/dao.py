"""Search DAO — reads from user, profile, kopartner_profile, bookings tables."""
from typing import Optional, Sequence

from sqlalchemy import select, func, and_, or_, desc
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import User, UserRole
from app.modules.user.models import Profile, KoPartnerProfile
from app.modules.services.models import Booking


class SearchDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    def _base_query(self):
        """Base query joining users + profiles + kopartner_profiles with eligibility filters."""
        return (
            select(User, Profile, KoPartnerProfile)
            .join(Profile, Profile.user_id == User.id)
            .join(KoPartnerProfile, KoPartnerProfile.user_id == User.id)
            .where(
                and_(
                    User.role == UserRole.kopartner,
                    User.is_active == True,
                    User.is_deleted == False,
                    KoPartnerProfile.profile_activated == True,
                    KoPartnerProfile.membership_paid == True,
                    Profile.profile_completed == True,
                    KoPartnerProfile.services.isnot(None),
                    func.JSON_LENGTH(KoPartnerProfile.services) > 0,
                )
            )
        )

    async def search(
        self,
        city: Optional[str] = None,
        pincode: Optional[str] = None,
        services: Optional[list] = None,
        online: Optional[bool] = None,
        name: Optional[str] = None,
        gender: Optional[str] = None,
        sort: str = "rating",
        offset: int = 0,
        limit: int = 20,
    ) -> tuple[list, int]:
        """Returns (results, total_count)."""
        q = self._base_query()

        # Filters
        if city:
            q = q.where(func.lower(Profile.city).contains(city.lower()))
        if pincode:
            q = q.where(Profile.pincode == pincode)
        if name:
            q = q.where(func.lower(Profile.name).contains(name.lower()))
        if gender:
            q = q.where(func.lower(Profile.gender) == gender.lower())
        if online is not None:
            q = q.where(KoPartnerProfile.is_online == online)
        
        # Explicit service drop-down selection filter
        if services and len(services) > 0:
            service_conditions = []
            for svc_key in services:
                if svc_key:
                    target_json = f'{{"service_key": "{svc_key}"}}'
                    service_conditions.append(
                        func.json_contains(KoPartnerProfile.services, target_json)
                    )

            if len(service_conditions) == 1:
                q = q.where(service_conditions[0])
            elif len(service_conditions) > 1:
                q = q.where(or_(*service_conditions))

        # Count
        count_q = select(func.count()).select_from(q.subquery())
        count_result = await self.db.execute(count_q)
        total = count_result.scalar_one()

        # Sort
        if sort == "reviews":
            q = q.order_by(desc(KoPartnerProfile.total_reviews))
        elif sort == "newest":
            q = q.order_by(desc(User.created_at))
        else:  # default: rating
            q = q.order_by(desc(KoPartnerProfile.rating))

        # Pagination
        q = q.offset(offset).limit(limit)

        result = await self.db.execute(q)
        rows = result.all()

        return rows, total

    async def get_by_user_id(self, user_id: str):
        """Get single KoPartner by user_id with eligibility check."""
        q = self._base_query().where(User.id == user_id)
        result = await self.db.execute(q)
        return result.one_or_none()

    async def get_recent_reviews(self, kopartner_id: str, limit: int = 5) -> list:
        """Get recent reviews for a KoPartner from completed bookings."""
        result = await self.db.execute(
            select(Booking.rating, Booking.review, Booking.reviewed_at)
            .where(
                and_(
                    Booking.kopartner_id == kopartner_id,
                    Booking.rating.isnot(None),
                )
            )
            .order_by(desc(Booking.reviewed_at))
            .limit(limit)
        )
        return result.all()
