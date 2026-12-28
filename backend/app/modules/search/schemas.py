"""Search response schemas — public-safe, no phone/email ever."""
from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel


class KoPartnerSearchResult(BaseModel):
    id: str
    name: Optional[str]
    city: Optional[str]
    pincode: Optional[str]
    profile_photo: Optional[str]
    bio: Optional[str]
    hobbies: Optional[List[str]]
    services: Optional[Any]
    availability: Optional[Any]
    rating: float
    total_reviews: int
    is_online: bool


class ReviewSummary(BaseModel):
    rating: int
    review: Optional[str]
    reviewed_at: Optional[datetime]


class KoPartnerDetailResult(KoPartnerSearchResult):
    member_since: Optional[datetime]
    recent_reviews: List[ReviewSummary] = []
