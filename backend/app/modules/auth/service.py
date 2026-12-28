"""
Auth service — all business logic.
Each method maps to one or more route operations.
DB operations that touch multiple tables use explicit transactions.
"""
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import (
    BadRequestError, ConflictError, NotFoundError, UnauthorizedError,
    ForbiddenError, OTPInvalidError, OTPExpiredError, OTPMaxAttemptsError,
    OTPAlreadySentError, TokenExpiredError, TokenInvalidError, TokenRevokedError,
)
from app.core.logger import get_logger
from app.core.security import (
    hash_password, verify_password,
    create_access_token, create_refresh_token_value, hash_token,
    generate_raw_token,
)
from app.modules.auth.dao import (
    UserDAO, OTPRecordDAO, RefreshTokenDAO, EmailVerificationTokenDAO,
)
from app.modules.auth.models import OTPPurpose, User, UserRole
from app.modules.auth.utils import (
    generate_otp, detect_identifier_type, mask_identifier,
    send_sms_otp, send_email_otp, send_verification_email,
)

logger = get_logger(__name__)

OTP_MAX_ATTEMPTS = 5
OTP_EXPIRE_MINUTES = 10
EMAIL_TOKEN_EXPIRE_HOURS = 24

# Default availability template
DEFAULT_AVAILABILITY = [
    {"day": "Monday",    "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Tuesday",   "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Wednesday", "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Thursday",  "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Friday",    "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Saturday",  "enabled": False, "start": "09:00", "end": "18:00"},
    {"day": "Sunday",    "enabled": False, "start": "09:00", "end": "18:00"},
]


def _normalize_phone(phone: str) -> str:
    """
    Normalize any phone format to plain 10-digit number.
    Kept as a utility for the migration script and any legacy paths.
    The Pydantic schema (validate_phone) now handles this at request time,
    so new data is always stored as 10 digits.
    """
    from app.modules.auth.schemas import normalize_phone as _norm
    try:
        return _norm(phone)
    except Exception:
        # Fallback: take last 10 digits
        clean = phone.strip().replace(" ", "").replace("-", "").lstrip("+")
        return clean[-10:] if len(clean) >= 10 else clean


class AuthService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.user_dao = UserDAO(db)
        self.otp_dao = OTPRecordDAO(db)
        self.refresh_dao = RefreshTokenDAO(db)
        self.email_token_dao = EmailVerificationTokenDAO(db)

    # ── Register ──────────────────────────────────────────────────────────────

    async def register(self, phone: str, email: str, password: str,
                      name: str = None, city: str = None, pincode: str = None,
                      gender: str = None, role_preference: str = None) -> dict:
        logger.info("register_attempt", phone=mask_identifier(phone), email=mask_identifier(email))

        # Uniqueness checks
        if await self.user_dao.get_by_phone(phone):
            raise ConflictError("Phone number already registered", error_code="PHONE_EXISTS")
        if await self.user_dao.get_by_email(email):
            raise ConflictError("Email already registered", error_code="EMAIL_EXISTS")

        # Determine role based on preference
        from app.modules.auth.models import UserRole
        role = UserRole.kopartner if role_preference in ("kopartner", "both") else UserRole.client

        # Create user
        user = await self.user_dao.create(
            phone=phone,
            email=email,
            hashed_password=hash_password(password),
            role=role,
        )

        # Auto-create profile with provided fields
        from app.modules.user.models import Profile
        profile = Profile(
            user_id=user.id,
            name=name,
            gender=gender,
            city=city,
            pincode=pincode,
            availability=DEFAULT_AVAILABILITY,
        )
        self.db.add(profile)
        await self.db.flush()

        # Auto-create kopartner_profile if role is kopartner
        if role == UserRole.kopartner:
            from app.modules.user.models import KoPartnerProfile
            kp = KoPartnerProfile(
                user_id=user.id,
                services=[],
                profile_activated=True,
            )
            self.db.add(kp)
            await self.db.flush()

        # Flush before issuing tokens
        await self.db.flush()

        # Issue tokens
        access_token = create_access_token(user.id, user.role.value)
        raw_refresh = create_refresh_token_value()
        await self.refresh_dao.create(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
        )

        logger.info("register_success", user_id=user.id)

        # CRITICAL: Commit user data NOW — don't let anything after this rollback the user
        await self.db.commit()

        return {
            "user": user,
            "access_token": access_token,
            "refresh_token": raw_refresh,
        }

    # ── Login ─────────────────────────────────────────────────────────────────

    async def login(self, identifier: str, password: str, user_agent: str = "", ip: str = "") -> dict:
        logger.info("login_attempt", identifier=mask_identifier(identifier))

        # Phone identifiers are already normalized to 10 digits by the Pydantic schema.
        # For email identifiers, look up directly.
        # We still run _normalize_phone as a safety net for any legacy callers.
        if "@" not in identifier:
            identifier = _normalize_phone(identifier)

        user = await self.user_dao.get_by_phone_or_email(identifier)

        # Use same error for wrong user or wrong password (no enumeration)
        if not user or not verify_password(password, user.hashed_password):
            logger.warning("login_failed_credentials", identifier=mask_identifier(identifier))
            raise UnauthorizedError("Invalid credentials", error_code="INVALID_CREDENTIALS")

        if not user.is_active or user.is_deleted:
            logger.warning("login_failed_inactive", user_id=user.id)
            raise ForbiddenError("Account is disabled", error_code="ACCOUNT_DISABLED")

        # Issue tokens
        access_token = create_access_token(user.id, user.role.value)
        raw_refresh = create_refresh_token_value()
        await self.refresh_dao.create(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            user_agent=user_agent,
            ip_address=ip,
        )

        await self.user_dao.set_last_login(user.id)

        # Lazy post-migration sanity check (runs once per user) — don't crash login if it fails
        try:
            await self._lazy_sanity_check(user)
        except Exception:
            pass

        logger.info("login_success", user_id=user.id)

        # CRITICAL: Commit login data NOW
        await self.db.commit()

        return {
            "user": user,
            "access_token": access_token,
            "refresh_token": raw_refresh,
        }

    async def _lazy_sanity_check(self, user: User) -> None:
        """One-time post-migration check: recompute profile_completed and membership_paid."""
        from app.modules.user.models import Profile, KoPartnerProfile
        from app.modules.user.dao import ProfileDAO, KoPartnerProfileDAO
        from sqlalchemy import select, update as sa_update

        profile_dao = ProfileDAO(self.db)
        profile = await profile_dao.get_by_user_id(user.id)
        if not profile or profile.post_sanity_checked:
            return

        # Recompute profile_completed
        is_kp = user.role == UserRole.kopartner
        await profile_dao.recalculate_completed(user.id, is_kopartner=is_kp)

        # Check membership consistency for KoPartners
        if is_kp:
            from app.modules.payment.models import Membership
            result = await self.db.execute(
                select(Membership).where(Membership.user_id == user.id, Membership.is_active == True)
            )
            active_membership = result.scalar_one_or_none()

            kp = await KoPartnerProfileDAO(self.db).get_by_user_id(user.id)
            if kp:
                should_be_paid = active_membership is not None
                if kp.membership_paid != should_be_paid:
                    await self.db.execute(
                        sa_update(KoPartnerProfile)
                        .where(KoPartnerProfile.user_id == user.id)
                        .values(membership_paid=should_be_paid)
                    )

        # Mark as checked
        await self.db.execute(
            sa_update(Profile).where(Profile.user_id == user.id).values(post_sanity_checked=True)
        )
        await self.db.flush()

    # ── Login with OTP ────────────────────────────────────────────────────────

    async def login_with_otp(self, phone: str, otp_code: str, user_agent: str = "", ip: str = "") -> dict:
        """Login using phone + OTP (no password needed)."""
        logger.info("login_otp_attempt", phone=mask_identifier(phone))

        # Phone is already normalized to 10 digits by the Pydantic schema.
        # Safety net for any legacy callers.
        phone = _normalize_phone(phone)

        user = await self.user_dao.get_by_phone(phone)
        if not user:
            raise UnauthorizedError("Invalid credentials", error_code="INVALID_CREDENTIALS")

        if not user.is_active or user.is_deleted:
            raise ForbiddenError("Account is disabled", error_code="ACCOUNT_DISABLED")

        # Verify OTP — look up by the normalized phone stored in DB
        record = await self.otp_dao.get_latest_valid(user.phone, OTPPurpose.verify_phone)
        if not record:
            raise OTPExpiredError()

        attempts = await self.otp_dao.increment_attempts(record.id)
        if attempts > OTP_MAX_ATTEMPTS:
            await self.otp_dao.mark_used(record.id)
            raise OTPMaxAttemptsError()

        if record.otp_code != otp_code:
            logger.warning("login_otp_wrong", phone=mask_identifier(phone), attempts=attempts)
            raise OTPInvalidError()

        # OTP valid — mark used
        await self.otp_dao.mark_used(record.id)

        # Also mark phone as verified (they proved ownership)
        if not user.is_phone_verified:
            await self.user_dao.update(user.id, is_phone_verified=True)

        # Issue tokens
        access_token = create_access_token(user.id, user.role.value)
        raw_refresh = create_refresh_token_value()
        await self.refresh_dao.create(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            user_agent=user_agent,
            ip_address=ip,
        )

        await self.user_dao.set_last_login(user.id)
        await self.db.flush()

        logger.info("login_otp_success", user_id=user.id)
        return {
            "user": user,
            "access_token": access_token,
            "refresh_token": raw_refresh,
        }

    # ── Logout ────────────────────────────────────────────────────────────────

    async def logout(self, raw_refresh_token: str) -> None:
        token_hash = hash_token(raw_refresh_token)
        record = await self.refresh_dao.get_by_hash(token_hash)
        if record and not record.is_revoked:
            await self.refresh_dao.revoke(record.id)
            logger.info("logout_success", user_id=record.user_id)

    # ── Refresh ───────────────────────────────────────────────────────────────

    async def refresh_access_token(self, raw_refresh_token: str) -> str:
        token_hash = hash_token(raw_refresh_token)
        record = await self.refresh_dao.get_by_hash(token_hash)

        if not record:
            raise TokenInvalidError()
        if record.is_revoked:
            raise TokenRevokedError()
        if record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
            raise TokenExpiredError()

        user = await self.user_dao.get_by_id(record.user_id)
        if not user or not user.is_active or user.is_deleted:
            raise UnauthorizedError("User not found or inactive")

        new_access_token = create_access_token(user.id, user.role.value)
        logger.info("token_refreshed", user_id=user.id)
        return new_access_token

    # ── Send OTP ──────────────────────────────────────────────────────────────

    async def send_otp(self, value: str, identifier_type: str) -> int:
        """
        Send OTP to phone or email.
        Returns seconds until expiry.
        """
        logger.info("send_otp_request", identifier=mask_identifier(value), type=identifier_type)

        purpose = (
            OTPPurpose.verify_phone if identifier_type == "phone" else OTPPurpose.verify_email
        )

        # Normalize phone before lookup so +91XXXXXXXXXX finds the 10-digit stored record
        lookup_value = _normalize_phone(value) if identifier_type == "phone" else value

        user = await self.user_dao.get_by_phone_or_email(lookup_value)
        if not user:
            raise NotFoundError("No account found with this identifier")

        # Always use the phone/email as stored in DB for OTP identifier
        otp_identifier = user.phone if identifier_type == "phone" else (user.email or value)

        existing = await self.otp_dao.get_latest_valid(otp_identifier, purpose)
        if existing:
            remaining = int(
                (existing.expires_at.replace(tzinfo=timezone.utc) - datetime.now(timezone.utc)).total_seconds()
            )
            if remaining > 540:
                raise OTPAlreadySentError(retry_after=min(remaining, 60))

        # Invalidate old OTPs
        await self.otp_dao.invalidate_all(otp_identifier, purpose)

        otp = generate_otp()
        await self.otp_dao.create(
            user_id=user.id,
            identifier=otp_identifier,
            otp_code=otp,
            purpose=purpose,
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=OTP_EXPIRE_MINUTES),
        )

        if identifier_type == "phone":
            await send_sms_otp(user.phone, otp, purpose.value)
        else:
            await send_email_otp(user.email or value, otp, purpose.value)

        logger.info("otp_sent", identifier=mask_identifier(value), purpose=purpose.value)
        return OTP_EXPIRE_MINUTES * 60

    # ── Verify Phone ──────────────────────────────────────────────────────────

    async def verify_phone(self, user: User, otp_code: str) -> User:
        logger.info("verify_phone_attempt", user_id=user.id)

        record = await self.otp_dao.get_latest_valid(user.phone, OTPPurpose.verify_phone)
        if not record:
            raise OTPExpiredError()

        attempts = await self.otp_dao.increment_attempts(record.id)
        if attempts > OTP_MAX_ATTEMPTS:
            await self.otp_dao.mark_used(record.id)
            raise OTPMaxAttemptsError()

        if record.otp_code != otp_code:
            logger.warning("verify_phone_wrong_otp", user_id=user.id, attempts=attempts)
            raise OTPInvalidError()

        # Mark OTP used + verify phone in one flush
        await self.otp_dao.mark_used(record.id)
        await self.user_dao.update(user.id, is_phone_verified=True)
        await self.db.flush()

        # Reload user
        updated = await self.user_dao.get_by_id(user.id)
        logger.info("phone_verified", user_id=user.id)
        return updated

    # ── Verify Email (OTP) ────────────────────────────────────────────────────

    async def verify_email_otp(self, user: User, otp_code: str) -> User:
        logger.info("verify_email_otp_attempt", user_id=user.id)

        if not user.email:
            raise BadRequestError("No email set on this account", error_code="NO_EMAIL")

        record = await self.otp_dao.get_latest_valid(user.email, OTPPurpose.verify_email)
        if not record:
            raise OTPExpiredError()

        attempts = await self.otp_dao.increment_attempts(record.id)
        if attempts > OTP_MAX_ATTEMPTS:
            await self.otp_dao.mark_used(record.id)
            raise OTPMaxAttemptsError()

        if record.otp_code != otp_code:
            logger.warning("verify_email_wrong_otp", user_id=user.id, attempts=attempts)
            raise OTPInvalidError()

        await self.otp_dao.mark_used(record.id)
        await self.user_dao.update(user.id, is_email_verified=True)
        await self.db.flush()

        updated = await self.user_dao.get_by_id(user.id)
        logger.info("email_verified_otp", user_id=user.id)
        return updated

    # ── Verify Email (magic link) ─────────────────────────────────────────────

    async def verify_email_token(self, raw_token: str) -> bool:
        token_hash = hash_token(raw_token)
        record = await self.email_token_dao.get_by_hash(token_hash)

        if not record or record.is_used:
            return False
        if record.expires_at.replace(tzinfo=timezone.utc) < datetime.now(timezone.utc):
            return False

        await self.email_token_dao.mark_used(record.id)
        await self.user_dao.update(record.user_id, is_email_verified=True)
        await self.db.flush()

        logger.info("email_verified", user_id=record.user_id)
        return True

    # ── Forgot Password ───────────────────────────────────────────────────────
    async def forgot_password(self, identifier: str) -> None:
        """
        Send OTP to phone or email for password reset.
        Always returns success — never reveals if account exists.
        """
        logger.info("forgot_password_request", identifier=mask_identifier(identifier))

        # Normalize phone before lookup
        lookup = _normalize_phone(identifier) if "@" not in identifier else identifier
        user = await self.user_dao.get_by_phone_or_email(lookup)

        if not user:
            logger.info("forgot_password_no_account", identifier=mask_identifier(identifier))
            return

        # IMPORTANT:
        # use exact stored phone format for OTP sending
        actual_identifier = user.phone if "@" not in identifier else user.email

        id_type = detect_identifier_type(actual_identifier)
        purpose = OTPPurpose.forgot_password

        existing = await self.otp_dao.get_latest_valid(actual_identifier, purpose)

        if existing:
            remaining = int(
                (
                    existing.expires_at.replace(tzinfo=timezone.utc)
                    - datetime.now(timezone.utc)
                ).total_seconds()
            )

            if remaining > 540:
                raise OTPAlreadySentError(retry_after=min(remaining, 60))

        await self.otp_dao.invalidate_all(actual_identifier, purpose)

        otp = generate_otp()

        await self.otp_dao.create(
            user_id=user.id,
            identifier=actual_identifier,
            otp_code=otp,
            purpose=purpose,
            expires_at=datetime.now(timezone.utc)
            + timedelta(minutes=OTP_EXPIRE_MINUTES),
        )

        if id_type == "phone":
            await send_sms_otp(actual_identifier, otp, purpose.value)
        else:
            await send_email_otp(actual_identifier, otp, purpose.value)

        logger.info(
            "forgot_password_otp_sent",
            identifier=mask_identifier(actual_identifier),
        )

    # ── Reset Password ────────────────────────────────────────────────────────

    async def reset_password(self, identifier: str, otp_code: str, new_password: str) -> None:
        logger.info("reset_password_attempt", identifier=mask_identifier(identifier))

        # Normalize phone so OTP lookup matches the stored 10-digit identifier
        lookup = _normalize_phone(identifier) if "@" not in identifier else identifier
        record = await self.otp_dao.get_latest_valid(lookup, OTPPurpose.forgot_password)
        if not record:
            raise OTPExpiredError()

        attempts = await self.otp_dao.increment_attempts(record.id)
        if attempts > OTP_MAX_ATTEMPTS:
            await self.otp_dao.mark_used(record.id)
            raise OTPMaxAttemptsError()

        if record.otp_code != otp_code:
            logger.warning("reset_password_wrong_otp", identifier=mask_identifier(identifier))
            raise OTPInvalidError()

        # Update password + revoke all refresh tokens (force re-login everywhere)
        await self.otp_dao.mark_used(record.id)
        await self.user_dao.update(record.user_id, hashed_password=hash_password(new_password))
        await self.refresh_dao.revoke_all_for_user(record.user_id)
        await self.db.flush()

        logger.info("password_reset_success", user_id=record.user_id)

    # ── Change Password ───────────────────────────────────────────────────────

    async def change_password(self, user: User, old_password: str, new_password: str) -> None:
        logger.info("change_password_attempt", user_id=user.id)

        if not verify_password(old_password, user.hashed_password):
            logger.warning("change_password_wrong_old", user_id=user.id)
            raise BadRequestError("Current password is incorrect", error_code="WRONG_PASSWORD")

        await self.user_dao.update(user.id, hashed_password=hash_password(new_password))
        # Revoke all refresh tokens except current — user stays logged in on this device
        await self.refresh_dao.revoke_all_for_user(user.id)
        await self.db.flush()

        logger.info("password_changed", user_id=user.id)
