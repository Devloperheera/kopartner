"""Booking/services schemas."""
import re
from datetime import date, datetime
from decimal import Decimal
from typing import Any, List, Optional
from pydantic import BaseModel, field_validator


class ServiceSelection(BaseModel):
    service_key: str


class CreateBookingRequest(BaseModel):
    kopartner_id: str
    selected_services: List[ServiceSelection]
    preferred_date: str  # YYYY-MM-DD
    preferred_time: str  # HH:MM
    notes: Optional[str] = None

    @field_validator("selected_services")
    @classmethod
    def check_services(cls, v):
        if not v:
            raise ValueError("At least one service must be selected")
        return v

    @field_validator("preferred_date")
    @classmethod
    def check_date(cls, v):
        try:
            d = date.fromisoformat(v)
            if d < date.today():
                raise ValueError("Date cannot be in the past")
        except ValueError as e:
            if "Date cannot" in str(e):
                raise
            raise ValueError("Date must be in YYYY-MM-DD format")
        return v

    @field_validator("preferred_time")
    @classmethod
    def check_time(cls, v):
        if not re.match(r"^\d{2}:\d{2}$", v):
            raise ValueError("Time must be in HH:MM format")
        h, m = int(v[:2]), int(v[3:])
        if not (0 <= h <= 23 and 0 <= m <= 59):
            raise ValueError("Invalid time value")
        return v

    @field_validator("notes")
    @classmethod
    def check_notes(cls, v):
        if v and len(v) > 1000:
            raise ValueError("Notes cannot exceed 1000 characters")
        return v


class RejectBookingRequest(BaseModel):
    reason: str

    @field_validator("reason")
    @classmethod
    def check_reason(cls, v):
        if not v or not v.strip():
            raise ValueError("Rejection reason is required")
        return v.strip()


class CompleteBookingRequest(BaseModel):
    rating: int
    review: Optional[str] = None

    @field_validator("rating")
    @classmethod
    def check_rating(cls, v):
        if v < 1 or v > 5:
            raise ValueError("Rating must be between 1 and 5")
        return v

    @field_validator("review")
    @classmethod
    def check_review(cls, v):
        if v and len(v) > 500:
            raise ValueError("Review cannot exceed 500 characters")
        return v


# ── Response schemas ──────────────────────────────────────────────────────────

class BookingPartyOut(BaseModel):
    id: str
    name: Optional[str] = None
    profile_photo: Optional[str] = None

    model_config = {"from_attributes": True}


class BookingOut(BaseModel):
    id: str
    client_id: str
    kopartner_id: str
    status: str
    selected_services: Any
    preferred_date: str
    preferred_time: str
    notes: Optional[str]
    rejection_reason: Optional[str]
    payout_done: bool
    payout_amount: Optional[Decimal]
    rating: Optional[int]
    review: Optional[str]
    reviewed_at: Optional[datetime]
    created_at: datetime
    accepted_at: Optional[datetime]
    completed_at: Optional[datetime]
    expires_at: datetime

    model_config = {"from_attributes": True}


class BookingDetailOut(BookingOut):
    client: Optional[BookingPartyOut] = None
    kopartner: Optional[BookingPartyOut] = None


class ServiceCatalogOut(BaseModel):
    key: str
    name: str
    default_rate: int
    description: Optional[str]

    model_config = {"from_attributes": True}
