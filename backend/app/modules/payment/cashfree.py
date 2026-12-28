"""
Cashfree payment gateway client.
Handles order creation, status check, and webhook signature verification.
"""
import hmac
import hashlib
from typing import Optional

import httpx

from app.core.config import settings
from app.core.logger import get_logger

logger = get_logger(__name__)


def _base_url() -> str:
    if settings.CASHFREE_ENVIRONMENT == "PRODUCTION":
        return "https://api.cashfree.com/pg"
    return "https://sandbox.cashfree.com/pg"


def _clean_phone(phone: str) -> str:
    """Extract 10-digit Indian phone number for Cashfree."""
    clean = phone.strip().replace(" ", "").replace("-", "")
    # Remove + prefix
    if clean.startswith("+"):
        clean = clean[1:]
    # Remove 91 country code prefix (only if result is 10 digits)
    if clean.startswith("91") and len(clean) == 12:
        clean = clean[2:]
    # Ensure 10 digits
    if len(clean) == 10:
        return clean
    # Fallback: take last 10 digits
    return clean[-10:] if len(clean) >= 10 else clean


def _headers() -> dict:
    return {
        "x-client-id": settings.CASHFREE_APP_ID,
        "x-client-secret": settings.CASHFREE_SECRET_KEY,
        "x-api-version": "2023-08-01",
        "Content-Type": "application/json",
    }


async def create_order(
    order_id: str,
    amount: float,
    customer_id: str,
    customer_phone: str,
    customer_email: str,
    return_url: str,
) -> dict:
    """
    Create a Cashfree payment order.
    Returns dict with order_id, payment_session_id, etc.
    Raises on failure.
    """
    payload = {
        "order_id": order_id,
        "order_amount": round(amount, 2),
        "order_currency": "INR",
        "customer_details": {
            "customer_id": customer_id[:45],
            "customer_phone": _clean_phone(customer_phone),
            "customer_email": customer_email or "noemail@kopartner.in",
        },
        "order_meta": {
            "return_url": return_url,
            "notify_url": f"{settings.BACKEND_URL}/api/v1/payments/webhook",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=30) as client:
            response = await client.post(
                f"{_base_url()}/orders",
                headers=_headers(),
                json=payload,
            )
            data = response.json()

            if response.status_code in (200, 201) and data.get("payment_session_id"):
                logger.info("cashfree_order_created", order_id=order_id, amount=amount)
                return data
            else:
                logger.error("cashfree_order_failed", order_id=order_id, status=response.status_code, response=data)
                raise Exception(f"Cashfree order creation failed: {data.get('message', str(data))}")
    except httpx.HTTPError as e:
        logger.error("cashfree_order_error", order_id=order_id, exc_info=True)
        raise Exception(f"Cashfree API error: {str(e)}") from e


async def get_order_status(order_id: str) -> dict:
    """
    Get payment status for an order.
    Returns dict with order_status, cf_order_id, etc.
    """
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.get(
                f"{_base_url()}/orders/{order_id}",
                headers=_headers(),
            )
            data = response.json()

            if response.status_code == 200:
                return data
            else:
                logger.error("cashfree_status_failed", order_id=order_id, status=response.status_code, response=data)
                raise Exception(f"Cashfree status check failed: {data.get('message', str(data))}")
    except httpx.HTTPError as e:
        logger.error("cashfree_status_error", order_id=order_id, exc_info=True)
        raise Exception(f"Cashfree API error: {str(e)}") from e


def verify_webhook_signature(timestamp: str, raw_body: bytes, received_signature: str) -> bool:
    """
    Verify Cashfree webhook signature.
    Returns True if valid.
    """
    try:
        payload = timestamp + raw_body.decode("utf-8")
        expected = hmac.new(
            settings.CASHFREE_SECRET_KEY.encode(),
            payload.encode(),
            hashlib.sha256,
        ).hexdigest()
        return hmac.compare_digest(expected, received_signature)
    except Exception:
        return False
