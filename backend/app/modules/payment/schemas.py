"""Payment schemas."""
from typing import List, Optional
from pydantic import BaseModel


class MembershipPaymentRequest(BaseModel):
    plan_key: str


class ServicePaymentRequest(BaseModel):
    """Pay for services upfront (no KoPartner selected yet)."""
    services: List[dict]  # [{"service_key": "elder_care"}, ...]


class BookingPaymentRequest(BaseModel):
    """Old flow — pay + book in one step (kept for backward compat)."""
    kopartner_id: str
    selected_services: List[dict]
    preferred_date: str
    preferred_time: str
    notes: Optional[str] = None


class VerifyPaymentRequest(BaseModel):
    order_id: str


class AssignBookingRequest(BaseModel):
    """Assign a paid service credit to a KoPartner."""
    transaction_id: str
    kopartner_id: str
    preferred_date: str
    preferred_time: str
    notes: Optional[str] = None


# ── Response schemas ──────────────────────────────────────────────────────────

from datetime import datetime
from decimal import Decimal
from typing import Any


class MembershipPlanOut(BaseModel):
    id: str
    key: str
    name: str
    base_amount: int
    original_amount: int
    duration_days: Optional[int]
    description: Optional[str]
    is_active: bool
    display_order: int

    model_config = {"from_attributes": True}


class TransactionOut(BaseModel):
    id: str
    user_id: str
    type: str
    amount: Decimal
    status: str
    provider: Optional[str]
    provider_order_id: Optional[str]
    provider_payment_id: Optional[str]
    reference_id: Optional[str]
    created_at: Optional[datetime]
    completed_at: Optional[datetime]

    model_config = {"from_attributes": True}


class MembershipStatusOut(BaseModel):
    is_active: bool = False
    plan_key: Optional[str] = None
    starts_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
