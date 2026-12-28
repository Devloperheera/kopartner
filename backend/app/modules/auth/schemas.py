"""
Pydantic request/response schemas for the auth module.
"""
import re
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, field_validator, model_validator


# ── Validators ────────────────────────────────────────────────────────────────

# Accepts: 9876543210 / +919876543210 / 919876543210
# Always normalizes to plain 10-digit format before storing
PHONE_RE = re.compile(r"^\+?91?(\d{10})$|^(\d{10})$")
PASSWORD_RE = re.compile(r"^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$")


def normalize_phone(v: str) -> str:
    """
    Strip +91 / 91 prefix and return plain 10-digit Indian mobile number.
    Raises ValueError if the result is not exactly 10 digits.

    Examples:
        +919876543210  →  9876543210
         919876543210  →  9876543210
           9876543210  →  9876543210
    """
    v = v.strip().replace(" ", "").replace("-", "")
    # Remove leading +
    if v.startswith("+"):
        v = v[1:]
    # Remove 91 country code only if it leaves exactly 10 digits
    if v.startswith("91") and len(v) == 12:
        v = v[2:]
    if not v.isdigit() or len(v) != 10:
        raise ValueError("Invalid phone number. Enter a 10-digit Indian mobile number.")
    return v


def validate_phone(v: str) -> str:
    return normalize_phone(v)


def validate_password(v: str) -> str:
    if len(v) < 6:
        raise ValueError("Password must be at least 6 characters")
    return v


# ── Request schemas ───────────────────────────────────────────────────────────

class RegisterRequest(BaseModel):
    phone: str
    email: EmailStr
    password: str
    name: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    gender: Optional[str] = None
    role_preference: Optional[str] = None  # 'client' | 'kopartner' | 'both'

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v): return validate_phone(v)

    # @field_validator("password")
    # @classmethod
    # def check_password(cls, v): return validate_password(v)

    @field_validator("gender")
    @classmethod
    def check_gender(cls, v):
        if v and v not in ("male", "female", "other"):
            raise ValueError("Gender must be male, female, or other")
        return v

    @field_validator("role_preference")
    @classmethod
    def check_role(cls, v):
        if v and v not in ("client", "kopartner", "both"):
            raise ValueError("Role must be client, kopartner, or both")
        return v


class LoginRequest(BaseModel):
    identifier: str   # phone or email
    password: str


class LoginOTPRequest(BaseModel):
    phone: str
    otp: str

    @field_validator("phone")
    @classmethod
    def check_phone(cls, v): return validate_phone(v)


class RefreshRequest(BaseModel):
    refresh_token: str


class LogoutRequest(BaseModel):
    refresh_token: str


class SendOTPRequest(BaseModel):
    value: str
    identifier_type: Literal["phone", "email"]

    @field_validator("value")
    @classmethod
    def check_value(cls, v, info):
        return v.strip()


class VerifyPhoneRequest(BaseModel):
    otp: str

    @field_validator("otp")
    @classmethod
    def check_otp(cls, v):
        v = v.strip()
        if not v.isdigit() or len(v) != 6:
            raise ValueError("OTP must be a 6-digit number")
        return v


class ForgotPasswordRequest(BaseModel):
    identifier: str  # phone or email


class ResetPasswordRequest(BaseModel):
    identifier: str
    otp: str
    new_password: str

    @field_validator("otp")
    @classmethod
    def check_otp(cls, v):
        v = v.strip()
        if not v.isdigit() or len(v) != 6:
            raise ValueError("OTP must be a 6-digit number")
        return v

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v): return validate_password(v)


class ChangePasswordRequest(BaseModel):
    old_password: str
    new_password: str

    @field_validator("new_password")
    @classmethod
    def check_password(cls, v): return validate_password(v)


# ── Response schemas ──────────────────────────────────────────────────────────

class UserPublic(BaseModel):
    id: str
    phone: str
    email: Optional[str]
    role: str
    is_active: bool
    is_email_verified: bool
    is_phone_verified: bool
    terms_accepted: bool = False

    model_config = {"from_attributes": True}

    @model_validator(mode="before")
    @classmethod
    def _derive_terms(cls, data):
        """Derive terms_accepted from terms_accepted_at on ORM objects."""
        if hasattr(data, "terms_accepted_at"):
            # It's an ORM object — SQLAlchemy model
            obj = data
            return {
                "id": obj.id,
                "phone": obj.phone,
                "email": obj.email,
                "role": obj.role.value if hasattr(obj.role, "value") else obj.role,
                "is_active": obj.is_active,
                "is_email_verified": obj.is_email_verified,
                "is_phone_verified": obj.is_phone_verified,
                "terms_accepted": obj.terms_accepted_at is not None,
            }
        if isinstance(data, dict) and "terms_accepted" not in data:
            data["terms_accepted"] = data.get("terms_accepted_at") is not None
        return data


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class AuthResponse(BaseModel):
    user: UserPublic
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
