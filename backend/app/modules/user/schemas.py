"""
Pydantic schemas for the user module.
"""
import re
from datetime import datetime
from decimal import Decimal
from typing import Any, List, Optional
from pydantic import BaseModel, field_validator, model_validator


# ── Availability ──────────────────────────────────────────────────────────────

VALID_DAYS = {"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}

class AvailabilitySlot(BaseModel):
    day: str
    enabled: bool
    start: str  # HH:MM
    end: str    # HH:MM

    @field_validator("day")
    @classmethod
    def check_day(cls, v):
        if v not in VALID_DAYS:
            raise ValueError(f"Invalid day: {v}")
        return v

    @field_validator("start", "end")
    @classmethod
    def check_time(cls, v):
        import re
        if not re.match(r"^\d{2}:\d{2}$", v):
            raise ValueError("Time must be in HH:MM format")
        h, m = int(v[:2]), int(v[3:])
        if not (0 <= h <= 23 and 0 <= m <= 59):
            raise ValueError("Invalid time value")
        return v


# ── Services ──────────────────────────────────────────────────────────────────

class ServiceEntry(BaseModel):
    service_key: str

    @field_validator("service_key")
    @classmethod
    def check_key(cls, v):
        if not v or not v.strip():
            raise ValueError("service_key is required")
        return v.strip()


# ── Profile ───────────────────────────────────────────────────────────────────

class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    gender: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    birth_year: Optional[int] = None
    bio: Optional[str] = None
    hobbies: Optional[List[str]] = None
    availability: Optional[List[AvailabilitySlot]] = None
    services: Optional[List[ServiceEntry]] = None  # KoPartner can update services via profile
    upi_id: Optional[str] = None

    @field_validator("gender")
    @classmethod
    def check_gender(cls, v):
        if v and v not in ("male", "female", "other"):
            raise ValueError("Gender must be male, female, or other")
        return v

    @field_validator("birth_year")
    @classmethod
    def check_birth_year(cls, v):
        if v is None:
            return v
        from datetime import date
        current_year = date.today().year
        age = current_year - v
        if age < 18:
            raise ValueError("Must be at least 18 years old")
        if age > 70:
            raise ValueError("Birth year seems invalid")
        return v

    @field_validator("pincode")
    @classmethod
    def check_pincode(cls, v):
        if v is not None and (not v.isdigit() or len(v) != 6):
            raise ValueError("Pincode must be 6 digits")
        return v

    @field_validator("hobbies")
    @classmethod
    def check_hobbies(cls, v):
        if v is not None:
            if len(v) > 20:
                raise ValueError("Maximum 20 hobbies allowed")
            for h in v:
                if len(h) > 50:
                    raise ValueError("Each hobby must be 50 characters or less")
        return v

    @field_validator("availability")
    @classmethod
    def check_availability(cls, v):
        # None means "don't update availability" — skip validation
        # Empty list means user sent [] which is invalid — must be 7 days or omitted
        if v is not None and len(v) > 0 and len(v) != 7:
            raise ValueError("Availability must contain exactly 7 days")
        # Treat empty list same as None (no update)
        if v is not None and len(v) == 0:
            return None
        return v

    @field_validator("upi_id")
    @classmethod
    def check_upi_id(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
            
        # Clean up accidental whitespace
        v = v.strip()
        
        # Standard UPI ID regex: username@handle
        # Username: alphanumeric, dots, hyphens (min 3 chars)
        # Handle: alphanumeric (min 2 chars)
        upi_regex = r"^[a-zA-Z0-9.\-_]{3,}@[a-zA-Z0-9]{2,}$"
        
        if not re.match(upi_regex, v):
            raise ValueError("Invalid UPI ID format. Expected format: username@bank")
            
        return v


# ── KoPartner upgrade ─────────────────────────────────────────────────────────

class KoPartnerUpgradeRequest(BaseModel):
    services: List[ServiceEntry]
    upi_id: Optional[str] = None

    @field_validator("services")
    @classmethod
    def check_services(cls, v):
        if not v:
            raise ValueError("At least one service is required")
        return v

    @field_validator("upi_id")
    @classmethod
    def check_upi(cls, v):
        if v is not None and "@" not in v:
            raise ValueError("Invalid UPI ID format")
        return v


# ── Document ──────────────────────────────────────────────────────────────────

class DocumentUpdate(BaseModel):
    label: Optional[str] = None


# ── Response models ───────────────────────────────────────────────────────────

class ProfileOut(BaseModel):
    id: str
    name: Optional[str]
    gender: Optional[str]
    city: Optional[str]
    pincode: Optional[str]
    birth_year: Optional[int]
    profile_photo: Optional[str]
    bio: Optional[str]
    hobbies: Optional[List[str]]
    availability: Optional[Any]
    profile_completed: bool
    updated_at: datetime

    model_config = {"from_attributes": True}


class KoPartnerProfileOut(BaseModel):
    id: str
    services: Any
    upi_id: Optional[str]
    profile_activated: bool
    membership_paid: bool
    is_online: bool
    last_online: Optional[datetime]
    rating: Optional[Decimal]
    total_reviews: int

    model_config = {"from_attributes": True}


class DocumentOut(BaseModel):
    id: str
    doc_type_key: str
    label: Optional[str]
    status: str
    rejection_reason: Optional[str]
    uploaded_at: datetime
    verified_at: Optional[datetime]
    verified_by: Optional[str]

    model_config = {"from_attributes": True}


class DocumentDetailOut(DocumentOut):
    """Includes file_url — only for single document fetch."""
    file_url: str

    model_config = {"from_attributes": True}


class DocumentTypeOut(BaseModel):
    key: str
    label: str
    is_required: bool
    allowed_file_types: Any
    max_size_mb: int

    model_config = {"from_attributes": True}


class PublicProfileOut(BaseModel):
    """Public view — no phone, email, pincode, birth_year, documents, UPI."""
    id: str
    name: Optional[str]
    city: Optional[str]
    profile_photo: Optional[str]
    bio: Optional[str]
    hobbies: Optional[List[str]]
    role: str
    kopartner_profile: Optional[KoPartnerProfileOut]

    model_config = {"from_attributes": True}
