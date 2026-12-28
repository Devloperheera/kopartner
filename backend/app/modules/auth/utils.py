"""
Auth utilities:
  - OTP generation
  - SMS/email delivery (delegates to notification/channels)
  - Identifier type detection
  - Masking helpers
"""
import random
import re
from typing import Literal

from app.core.config import settings
from app.core.logger import get_logger
from app.modules.notification.channels.sms import send_dlt_sms
from app.modules.notification.channels.email import send_email, build_html_email

logger = get_logger(__name__)

PHONE_RE = re.compile(r"^\+?[1-9]\d{9,14}$")


def generate_otp(length: int = 6) -> str:
    """Generate a cryptographically random numeric OTP."""
    return "".join([str(random.SystemRandom().randint(0, 9)) for _ in range(length)])


def detect_identifier_type(value: str) -> Literal["phone", "email"]:
    """Detect whether a string is a phone number or email."""
    if "@" in value:
        return "email"
    return "phone"


def mask_identifier(value: str) -> str:
    """Partially mask phone/email for safe logging."""
    if "@" in value:
        local, domain = value.split("@", 1)
        return f"{local[:2]}****@{domain}"
    if len(value) >= 6:
        return value[:3] + "****" + value[-3:]
    return "****"


# ── SMS OTP (via shared channel) ──────────────────────────────────────────────

async def send_sms_otp(phone: str, otp: str, purpose: str) -> bool:
    """Send OTP via Fast2SMS DLT route. Returns True on success."""
    template_id = settings.DLT_OTP_TEMPLATE_ID
    if not template_id:
        logger.warning("sms_otp_skipped", reason="DLT_OTP_TEMPLATE_ID not set", phone=mask_identifier(phone))
        return False

    success, error = await send_dlt_sms(phone, template_id, f"{otp}|")

    if success:
        logger.info("sms_otp_sent", phone=mask_identifier(phone), purpose=purpose)
    else:
        logger.warning("sms_otp_failed", phone=mask_identifier(phone), error=error)

    return success


# ── Email OTP (via shared channel) ────────────────────────────────────────────

async def send_email_otp(email: str, otp: str, purpose: str) -> bool:
    """Send OTP via Gmail. Returns True on success."""
    purpose_label = {
        "verify_phone": "Phone Verification",
        "verify_email": "Email Verification",
        "forgot_password": "Password Reset",
    }.get(purpose, "Verification")

    subject = f"KoPartner — {purpose_label} OTP"
    body_html = f"""
      <p>Your OTP is:</p>
      <h1 style="letter-spacing:8px;color:#1f2937">{otp}</h1>
      <p>Valid for <strong>10 minutes</strong>. Do not share this code.</p>
      <small style="color:#9ca3af">If you didn't request this, ignore this email.</small>
    """
    html = build_html_email(f"KoPartner — {purpose_label}", body_html)

    success, error = await send_email(email, subject, html)

    if success:
        logger.info("email_otp_sent", email=mask_identifier(email), purpose=purpose)
    else:
        logger.warning("email_otp_failed", email=mask_identifier(email), error=error)

    return success


# ── Email verification magic link (via shared channel) ────────────────────────

async def send_verification_email(email: str, raw_token: str) -> bool:
    """Send magic link for email verification. Returns True on success."""
    link = f"{settings.FRONTEND_URL}/verify-email?token={raw_token}"
    subject = "KoPartner — Verify your email address"
    body_html = f"""
      <p>Click the button below to verify your email address. This link expires in 24 hours.</p>
      <a href="{link}" style="display:inline-block;padding:12px 24px;background:#6d28d9;color:#fff;text-decoration:none;border-radius:6px;margin:16px 0">
        Verify Email
      </a>
      <p>Or copy this link: <a href="{link}">{link}</a></p>
      <small style="color:#9ca3af">If you didn't create a KoPartner account, ignore this email.</small>
    """
    html = build_html_email("Verify your KoPartner email", body_html)

    success, error = await send_email(email, subject, html)

    if success:
        logger.info("verification_email_sent", email=mask_identifier(email))
    else:
        logger.warning("verification_email_failed", email=mask_identifier(email), error=error)

    return success
