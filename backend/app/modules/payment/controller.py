"""Payment controller."""
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success, created
from app.modules.auth.models import User
from app.modules.payment.service import PaymentService
from app.modules.payment.schemas import (
    MembershipPaymentRequest, BookingPaymentRequest, ServicePaymentRequest,
    VerifyPaymentRequest, AssignBookingRequest,
    MembershipPlanOut, TransactionOut, MembershipStatusOut,
)


class PaymentController:
    def __init__(self, db: AsyncSession):
        self.service = PaymentService(db)

    async def list_plans(self):
        plans = await self.service.list_plans()
        return success(data={
            "plans": [MembershipPlanOut.model_validate(p).model_dump() for p in plans]
        })

    async def membership_status(self, current_user: User):
        data = await self.service.get_membership_status(current_user)
        return success(data=data)

    async def create_membership_payment(self, current_user: User, data: MembershipPaymentRequest):
        result = await self.service.create_membership_payment(current_user, data.plan_key)
        return created(data=result, message="Payment order created")

    async def create_booking_payment(self, current_user: User, data: BookingPaymentRequest):
        result = await self.service.create_booking_payment(current_user, data.model_dump())
        return created(data=result, message="Payment order created")

    async def create_service_payment(self, current_user: User, data: ServicePaymentRequest):
        result = await self.service.create_service_payment(current_user, data.services)
        return created(data=result, message="Service payment order created")

    async def assign_booking(self, current_user: User, data: AssignBookingRequest):
        result = await self.service.assign_booking(current_user, data.model_dump())
        return created(data=result, message="Booking created from service credit")

    async def get_service_credits(self, current_user: User):
        credits = await self.service.get_service_credits(current_user)
        return success(data={"credits": credits})

    async def verify_payment(self, current_user: User, data: VerifyPaymentRequest):
        result = await self.service.verify_payment(current_user, data.order_id)
        status = result.get("status", "unknown")
        msg = "Payment verified successfully" if status == "success" else "Payment failed or was cancelled"
        return success(data=result, message=msg)

    async def list_transactions(self, current_user: User, type_filter, status_filter, page, page_size):
        data = await self.service.list_transactions(current_user, type_filter, status_filter, page, page_size)
        return success(data={
            "transactions": [TransactionOut.model_validate(t).model_dump() for t in data["transactions"]],
            "total": data["total"],
            "page": data["page"],
            "page_size": data["page_size"],
        })

    async def get_transaction(self, current_user: User, txn_id: str):
        txn = await self.service.get_transaction(current_user, txn_id)
        return success(data=TransactionOut.model_validate(txn).model_dump())
