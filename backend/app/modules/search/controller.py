"""Search controller."""
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success
from app.modules.search.service import SearchService


class SearchController:
    def __init__(self, db: AsyncSession):
        self.service = SearchService(db)

    async def search_kopartners(
        self, city, pincode, services, online, name, gender, sort, page, page_size
    ):
        data = await self.service.search_kopartners(
            city=city, pincode=pincode, services=services,
            online=online, name=name, gender=gender, sort=sort,
            page=page, page_size=page_size,
        )
        return success(data=data)

    async def get_kopartner_profile(self, user_id: str):
        data = await self.service.get_kopartner_profile(user_id)
        return success(data=data)
