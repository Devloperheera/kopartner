"""Admin module schemas."""
from typing import Optional, List
from pydantic import BaseModel


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class UserStatusUpdate(BaseModel):
    is_active: bool


class UserEditRequest(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    phone: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    role: Optional[str] = None
    gender: Optional[str] = None


class MembershipActionRequest(BaseModel):
    plan_key: str  # 6month, 1year, lifetime
    action: str    # activate, extend, revoke


class PayoutRequest(BaseModel):
    payout_amount: Optional[float] = None
