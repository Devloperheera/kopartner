"""Search service."""
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundError
from app.core.logger import get_logger
from app.modules.search.dao import SearchDAO

logger = get_logger(__name__)


class SearchService:
    def __init__(self, db: AsyncSession):
        self.dao = SearchDAO(db)

    async def search_kopartners(
        self,
        city: Optional[str],
        pincode: Optional[str],
        services: Optional[list],
        online: Optional[bool],
        name: Optional[str],
        gender: Optional[str],
        sort: str,
        page: int,
        page_size: int,
    ) -> dict:
        offset = (page - 1) * page_size
        rows, total = await self.dao.search(
            city=city, pincode=pincode, services=services,
            online=online, name=name, gender=gender, sort=sort,
            offset=offset, limit=page_size,
        )

        kopartners = []
        for user, profile, kp_profile in rows:
            kopartners.append({
                "id": user.id,
                "name": profile.name,
                "city": profile.city,
                "pincode": profile.pincode,
                "profile_photo": profile.profile_photo,
                "bio": profile.bio,
                "hobbies": profile.hobbies,
                "services": kp_profile.services,
                "availability": profile.availability,
                "rating": float(kp_profile.rating or 0),
                "total_reviews": kp_profile.total_reviews or 0,
                "is_online": kp_profile.is_online,
            })

        logger.info("search_performed", filters={"city": city, "service": services, "name": name}, total=total, page=page)
        return {"kopartners": kopartners, "total": total, "page": page, "page_size": page_size}

    async def get_kopartner_profile(self, user_id: str) -> dict:
        row = await self.dao.get_by_user_id(user_id)
        if not row:
            raise NotFoundError("KoPartner not found", error_code="KOPARTNER_NOT_FOUND")

        user, profile, kp_profile = row
        reviews_raw = await self.dao.get_recent_reviews(user_id)

        recent_reviews = [
            {"rating": r.rating, "review": r.review, "reviewed_at": r.reviewed_at}
            for r in reviews_raw
        ]

        logger.info("profile_viewed", target_user_id=user_id)

        return {
            "id": user.id,
            "name": profile.name,
            "city": profile.city,
            "pincode": profile.pincode,
            "profile_photo": profile.profile_photo,
            "bio": profile.bio,
            "hobbies": profile.hobbies,
            "services": kp_profile.services,
            "availability": profile.availability,
            "rating": float(kp_profile.rating or 0),
            "total_reviews": kp_profile.total_reviews or 0,
            "is_online": kp_profile.is_online,
            "member_since": user.created_at,
            "recent_reviews": recent_reviews,
        }
