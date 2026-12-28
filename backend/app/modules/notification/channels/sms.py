"""SMS delivery via Fast2SMS — shared across all modules."""
import httpx
from app.core.config import settings
from app.core.logger import get_logger

logger = get_logger(__name__)


def _clean_phone(phone: str) -> str:
    """Strip to 10-digit Indian number for Fast2SMS."""
    clean = phone.lstrip("+")
    if clean.startswith("91") and len(clean) == 12:
        clean = clean[2:]
    return clean


async def send_sms(phone: str, message: str) -> tuple[bool, str]:
    """
    Send SMS via Fast2SMS quick route (non-DLT, for general notifications).
    Returns (success, error_message).
    """
    if not settings.FAST2SMS_API_KEY:
        return False, "FAST2SMS_API_KEY not configured"

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                "https://www.fast2sms.com/dev/bulkV2",
                params={
                    "authorization": settings.FAST2SMS_API_KEY,
                    "route": "q",
                    "message": message,
                    "flash": "0",
                    "numbers": _clean_phone(phone),
                },
            )
            data = response.json()
            if response.status_code == 200 and data.get("return") is True:
                return True, ""
            return False, str(data.get("message", "Unknown error"))
    except Exception as e:
        return False, str(e)


async def send_dlt_sms(phone: str, template_id: str, variables: str) -> tuple[bool, str]:
    """
    Send DLT template SMS via Fast2SMS (for OTP, booking notifications, etc.).
    `variables` is pipe-separated e.g. "123456|" for OTP.
    Returns (success, error_message).
    """
    if not settings.FAST2SMS_API_KEY:
        return False, "FAST2SMS_API_KEY not configured"

    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                "https://www.fast2sms.com/dev/bulkV2",
                params={
                    "authorization": settings.FAST2SMS_API_KEY,
                    "route": "dlt",
                    "sender_id": settings.FAST2SMS_SENDER_ID,
                    "message": template_id,
                    "variables_values": variables,
                    "flash": "0",
                    "numbers": _clean_phone(phone),
                },
            )
            data = response.json()
            if response.status_code == 200 and data.get("return") is True:
                return True, ""
            return False, str(data.get("message", "Unknown error"))
    except Exception as e:
        return False, str(e)
