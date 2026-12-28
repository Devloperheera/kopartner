"""Email delivery via AWS SES — shared across all modules."""
import boto3
from botocore.exceptions import ClientError

from app.core.config import settings
from app.core.logger import get_logger

logger = get_logger(__name__)

_ses_client = None


def _get_ses_client():
    global _ses_client
    if _ses_client is None and settings.SES_ACCESS_KEY and settings.SES_SECRET_KEY:
        _ses_client = boto3.client(
            "ses",
            region_name=settings.SES_REGION or "ap-south-1",
            aws_access_key_id=settings.SES_ACCESS_KEY,
            aws_secret_access_key=settings.SES_SECRET_KEY,
        )
    return _ses_client


async def send_email(to: str, subject: str, html_body: str) -> tuple[bool, str]:
    """
    Send email via AWS SES.
    Returns (success, error_message).
    """
    client = _get_ses_client()
    from_email = settings.SES_FROM_EMAIL
    if not client or not from_email:
        return False, "SES not configured"

    from_address = f"{settings.EMAIL_FROM_NAME} <{from_email}>"

    try:
        client.send_email(
            Source=from_address,
            Destination={"ToAddresses": [to]},
            Message={
                "Subject": {"Data": subject, "Charset": "UTF-8"},
                "Body": {"Html": {"Data": html_body, "Charset": "UTF-8"}},
            },
        )
        logger.info("email_sent", to=to, subject=subject)
        return True, ""
    except ClientError as e:
        error_msg = e.response["Error"]["Message"]
        logger.error("email_send_failed", to=to, error=error_msg)
        return False, error_msg
    except Exception as e:
        logger.error("email_send_failed", to=to, error=str(e))
        return False, str(e)


def build_html_email(title: str, body_html: str) -> str:
    """Build a standard KoPartner branded email wrapper."""
    return f"""
    <html><body style="font-family:Arial,sans-serif;max-width:500px;margin:auto;padding:20px">
      <h2 style="color:#6d28d9;margin-bottom:8px">{title}</h2>
      <div style="color:#374151;line-height:1.6">{body_html}</div>
      <hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0"/>
      <small style="color:#9ca3af">KoPartner — India's #1 Social Support Platform</small>
    </body></html>
    """
