"""Payment router."""
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.core.responses import success as success_response
from app.core.logger import get_logger
from app.modules.auth.models import User
from app.modules.payment.controller import PaymentController
from app.modules.payment.schemas import MembershipPaymentRequest, ServicePaymentRequest, VerifyPaymentRequest, AssignBookingRequest
from app.modules.payment import cashfree

logger = get_logger(__name__)

router = APIRouter(prefix="/payments", tags=["payments"])


def get_controller(db: AsyncSession = Depends(get_db)) -> PaymentController:
    return PaymentController(db)


@router.get("/plans")
async def list_plans(ctrl: PaymentController = Depends(get_controller)):
    return await ctrl.list_plans()


@router.get("/membership-status")
async def membership_status(
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    return await ctrl.membership_status(current_user)


@router.post("/membership", status_code=201)
async def create_membership_payment(
    data: MembershipPaymentRequest,
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    return await ctrl.create_membership_payment(current_user, data)


@router.post("/service", status_code=201)
async def create_service_payment(
    data: ServicePaymentRequest,
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    """Pay for services upfront. Returns payment session. After payment, user can search & book."""
    return await ctrl.create_service_payment(current_user, data)


@router.post("/assign-booking", status_code=201)
async def assign_booking(
    data: AssignBookingRequest,
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    """Assign a paid service credit to a KoPartner (create booking from credit)."""
    return await ctrl.assign_booking(current_user, data)


@router.get("/credits")
async def get_service_credits(
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    """Get user's unused service credits (paid but not yet booked)."""
    return await ctrl.get_service_credits(current_user)


@router.post("/verify")
async def verify_payment(
    data: VerifyPaymentRequest,
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    return await ctrl.verify_payment(current_user, data)


@router.post("/webhook")
async def webhook(request: Request, db: AsyncSession = Depends(get_db)):
    """Cashfree webhook — no auth, verified via signature."""
    raw_body = await request.body()
    timestamp = request.headers.get("x-cashfree-timestamp", "")
    signature = request.headers.get("x-cashfree-signature", "")

    # Verify signature
    if signature and not cashfree.verify_webhook_signature(timestamp, raw_body, signature):
        logger.error("webhook_invalid_signature")
        from app.core.responses import error
        return error("Invalid signature", error_code="INVALID_WEBHOOK_SIGNATURE", status_code=400)

    import json
    try:
        payload = json.loads(raw_body)
    except Exception:
        return success_response(message="OK")

    order_id = payload.get("data", {}).get("order", {}).get("order_id")
    event_type = payload.get("type", "")

    if order_id:
        from app.modules.payment.service import PaymentService
        service = PaymentService(db)
        await service.process_webhook(order_id, event_type, payload)

    return success_response(message="OK")


@router.get("/my")
async def list_transactions(
    type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    return await ctrl.list_transactions(current_user, type, status, page, page_size)


@router.get("/{transaction_id}")
async def get_transaction(
    transaction_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: PaymentController = Depends(get_controller),
):
    return await ctrl.get_transaction(current_user, transaction_id)
