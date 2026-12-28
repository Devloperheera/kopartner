"""Payment service — business logic for membership + booking payments."""
from datetime import datetime, timedelta
from decimal import Decimal
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import update

from app.core.config import settings
from app.core.exceptions import BadRequestError, NotFoundError, ForbiddenError
from app.core.logger import get_logger
from app.modules.auth.models import User, UserRole
from app.modules.auth.dao import UserDAO
from app.modules.user.dao import ProfileDAO, KoPartnerProfileDAO
from app.modules.services.dao import BookingDAO, ServiceCatalogDAO
from app.modules.services.models import BookingStatus
from app.modules.payment.dao import MembershipPlanDAO, MembershipDAO, TransactionDAO
from app.modules.payment.models import TransactionType, TransactionStatus
from app.modules.payment import cashfree
from app.modules.notification.service import NotificationService

logger = get_logger(__name__)

PAYMENT_EXPIRY_HOURS = 24


class PaymentService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.plan_dao = MembershipPlanDAO(db)
        self.membership_dao = MembershipDAO(db)
        self.txn_dao = TransactionDAO(db)
        self.user_dao = UserDAO(db)
        self.profile_dao = ProfileDAO(db)
        self.kp_dao = KoPartnerProfileDAO(db)
        self.booking_dao = BookingDAO(db)
        self.catalog_dao = ServiceCatalogDAO(db)
        self.notif_service = NotificationService(db)

    # ── List plans ────────────────────────────────────────────────────────────

    async def list_plans(self) -> list:
        return list(await self.plan_dao.get_active())

    # ── Membership status ─────────────────────────────────────────────────────

    async def get_membership_status(self, user: User) -> dict:
        membership = await self.membership_dao.get_active_for_user(user.id)
        if not membership:
            return {"has_membership": False, "is_active": False}

        plan = await self.plan_dao.get_by_key(membership.plan_key)
        days_remaining = None
        if membership.expires_at:
            delta = membership.expires_at - datetime.utcnow()
            days_remaining = max(0, delta.days)

        return {
            "has_membership": True,
            "plan_key": membership.plan_key,
            "plan_name": plan.name if plan else membership.plan_key,
            "starts_at": membership.starts_at,
            "expires_at": membership.expires_at,
            "is_active": membership.is_active,
            "days_remaining": days_remaining,
        }

    # ── Create membership payment ─────────────────────────────────────────────

    async def create_membership_payment(self, user: User, plan_key: str) -> dict:
        # Must be kopartner
        if user.role != UserRole.kopartner:
            raise ForbiddenError("Only KoPartners can purchase membership", error_code="NOT_KOPARTNER")

        # Validate plan
        plan = await self.plan_dao.get_by_key(plan_key)
        if not plan:
            raise BadRequestError("Invalid plan", error_code="INVALID_PLAN")

        # Check existing active membership
        existing = await self.membership_dao.get_active_for_user(user.id)
        if existing:
            raise BadRequestError("You already have an active membership", error_code="ALREADY_ACTIVE_MEMBERSHIP")

        amount = round(float(plan.base_amount) * 1.18, 2)  # Include GST
        now = datetime.utcnow()

        # Create transaction
        txn = await self.txn_dao.create(
            user_id=user.id,
            type=TransactionType.membership,
            amount=amount,
            reference_id=plan_key,
            expires_at=now + timedelta(hours=PAYMENT_EXPIRY_HOURS),
        )
        await self.db.flush()

        # Create Cashfree order
        order_id = f"KP_MEM_{txn.id[:8]}"
        return_url = f"{settings.FRONTEND_URL}/payment-status?order_id={order_id}"

        try:
            cf_response = await cashfree.create_order(
                order_id=order_id,
                amount=amount,
                customer_id=user.id,
                customer_phone=user.phone,
                customer_email=user.email or "",
                return_url=return_url,
            )
        except Exception as e:
            await self.txn_dao.update(txn.id, status=TransactionStatus.failed)
            await self.db.flush()
            logger.error("membership_order_failed", user_id=user.id, error=str(e), detail=repr(e))
            raise BadRequestError(f"Payment order creation failed: {str(e)}", error_code="PAYMENT_ORDER_FAILED")

        # Update transaction with provider order ID
        await self.txn_dao.update(txn.id, provider_order_id=order_id)
        await self.db.flush()

        logger.info("membership_payment_created", user_id=user.id, plan=plan_key, order_id=order_id)

        return {
            "transaction_id": txn.id,
            "order_id": order_id,
            "payment_session_id": cf_response.get("payment_session_id"),
            "amount": amount,
            "environment": settings.CASHFREE_ENVIRONMENT,
            "plan": {"key": plan.key, "name": plan.name},
        }

    # ── Create booking payment ────────────────────────────────────────────────

    async def create_booking_payment(self, user: User, data: dict) -> dict:
        # Validate client eligibility
        profile = await self.profile_dao.get_by_user_id(user.id)
        if not profile or not profile.profile_completed:
            raise BadRequestError(" ", error_code="PROFILE_INCOMPLETE")
        if not user.is_phone_verified:
            raise BadRequestError("Verify your phone number before booking", error_code="PHONE_NOT_VERIFIED")
        if not user.is_email_verified:
            raise BadRequestError("Verify your email before booking", error_code="EMAIL_NOT_VERIFIED")

        kopartner_id = data["kopartner_id"]
        if kopartner_id == user.id:
            raise BadRequestError("Cannot book yourself", error_code="CANNOT_BOOK_SELF")

        # Validate KoPartner
        kopartner = await self.user_dao.get_by_id(kopartner_id)
        if not kopartner or kopartner.role != UserRole.kopartner or not kopartner.is_active:
            raise NotFoundError("KoPartner not found", error_code="KOPARTNER_NOT_FOUND")

        kp_profile = await self.kp_dao.get_by_user_id(kopartner_id)
        if not kp_profile or not kp_profile.profile_activated:
            raise NotFoundError("KoPartner not available", error_code="KOPARTNER_NOT_FOUND")

        # Check KoPartner membership
        kp_membership = await self.membership_dao.get_active_for_user(kopartner_id)
        if not kp_membership:
            raise BadRequestError("KoPartner has no active membership", error_code="KOPARTNER_NO_MEMBERSHIP")

        # Validate services and calculate amount
        selected = []
        total_amount = 0
        for svc in data["selected_services"]:
            service_key = svc.get("service_key")
            catalog_entry = await self.catalog_dao.get_by_key(service_key)
            if not catalog_entry:
                raise BadRequestError(f"Invalid service: {service_key}", error_code="INVALID_SERVICE_KEY")
            rate = catalog_entry.default_rate
            # Check KoPartner custom rate
            if kp_profile.services:
                for kp_svc in kp_profile.services:
                    if kp_svc.get("service_key") == service_key and kp_svc.get("custom_rate"):
                        rate = kp_svc["custom_rate"]
                        break
            selected.append({"service_key": service_key, "rate": rate})
            total_amount += rate

        now = datetime.utcnow()

        # Create booking in payment_pending state
        from app.modules.services.models import Booking
        booking = Booking(
            client_id=user.id,
            kopartner_id=kopartner_id,
            status=BookingStatus.payment_pending,
            selected_services=selected,
            preferred_date=data["preferred_date"],
            preferred_time=data["preferred_time"],
            notes=data.get("notes"),
            payout_amount=total_amount,
            expires_at=now + timedelta(hours=48),
        )
        self.db.add(booking)
        await self.db.flush()
        await self.db.refresh(booking)

        # Create transaction
        txn = await self.txn_dao.create(
            user_id=user.id,
            type=TransactionType.booking,
            amount=float(total_amount),
            reference_id=booking.id,
            expires_at=now + timedelta(hours=PAYMENT_EXPIRY_HOURS),
        )
        await self.db.flush()

        # Create Cashfree order
        order_id = f"KP_BK_{txn.id[:8]}"
        return_url = f"{settings.FRONTEND_URL}/payment-status?order_id={order_id}"

        try:
            cf_response = await cashfree.create_order(
                order_id=order_id,
                amount=float(total_amount),
                customer_id=user.id,
                customer_phone=user.phone,
                customer_email=user.email or "",
                return_url=return_url,
            )
        except Exception as e:
            await self.txn_dao.update(txn.id, status=TransactionStatus.failed)
            await self.booking_dao.update(booking.id, status=BookingStatus.cancelled)
            await self.db.flush()
            logger.error("booking_order_failed", user_id=user.id, error=str(e))
            raise BadRequestError("Payment order creation failed", error_code="PAYMENT_ORDER_FAILED")

        await self.txn_dao.update(txn.id, provider_order_id=order_id)
        await self.db.flush()

        logger.info("booking_payment_created", user_id=user.id, booking_id=booking.id, order_id=order_id)

        return {
            "transaction_id": txn.id,
            "booking_id": booking.id,
            "order_id": order_id,
            "payment_session_id": cf_response.get("payment_session_id"),
            "amount": total_amount,
            "environment": settings.CASHFREE_ENVIRONMENT,
        }

    # ── Verify payment ────────────────────────────────────────────────────────

    async def verify_payment(self, user: User, order_id: str) -> dict:
        txn = await self.txn_dao.get_by_order_id(order_id)
        if not txn or txn.user_id != user.id:
            raise NotFoundError("Transaction not found", error_code="TRANSACTION_NOT_FOUND")

        # Already processed
        if txn.status in (TransactionStatus.success, TransactionStatus.failed, TransactionStatus.expired):
            return {"transaction_id": txn.id, "status": txn.status.value, "type": txn.type.value}

        # Lazy expiry check
        from app.modules.scheduler.lazy_checks import check_transaction_expiry
        if await check_transaction_expiry(self.db, txn):
            # Also cancel associated booking
            if txn.type == TransactionType.booking and txn.reference_id:
                await self.booking_dao.update(txn.reference_id, status=BookingStatus.cancelled)
            await self.db.flush()
            return {"transaction_id": txn.id, "status": "expired", "type": txn.type.value}

        # Check with Cashfree
        try:
            cf_status = await cashfree.get_order_status(order_id)
        except Exception as e:
            logger.error("verify_cashfree_failed", order_id=order_id, error=str(e))
            raise BadRequestError("Payment verification failed", error_code="VERIFICATION_FAILED")

        order_status = cf_status.get("order_status", "").upper()
        now = datetime.utcnow()

        if order_status == "PAID":
            return await self._process_success(txn, cf_status, now)
        else:
            return await self._process_failure(txn, order_status, now)

    # ── Webhook ───────────────────────────────────────────────────────────────

    async def process_webhook(self, order_id: str, event_type: str, cf_data: dict) -> None:
        txn = await self.txn_dao.get_by_order_id(order_id)
        if not txn:
            logger.warning("webhook_txn_not_found", order_id=order_id)
            return

        # Already processed — idempotent
        if txn.status in (TransactionStatus.success, TransactionStatus.failed):
            return

        now = datetime.utcnow()

        if "SUCCESS" in event_type.upper() or "PAID" in event_type.upper():
            await self._process_success(txn, cf_data, now)
        elif "FAILED" in event_type.upper():
            await self._process_failure(txn, event_type, now)

    # ── Internal helpers ──────────────────────────────────────────────────────

    async def _process_success(self, txn, cf_data: dict, now: datetime) -> dict:
        payment_id = ""
        if isinstance(cf_data, dict):
            payments = cf_data.get("payments") or cf_data.get("payment_details") or []
            if payments and isinstance(payments, list):
                payment_id = payments[0].get("cf_payment_id", "")

        await self.txn_dao.update(
            txn.id,
            status=TransactionStatus.success,
            completed_at=now,
            provider_payment_id=payment_id,
            # Merge cf_data with existing provider_data (don't overwrite services list)
            provider_data={**(txn.provider_data or {}), "cf_response": cf_data} if txn.provider_data else cf_data,
        )

        result = {"transaction_id": txn.id, "status": "success", "type": txn.type.value}

        if txn.type == TransactionType.membership:
            await self._activate_membership(txn, now)
            membership = await self.membership_dao.get_by_user(txn.user_id)
            result["membership"] = {
                "plan_key": membership.plan_key,
                "starts_at": membership.starts_at.isoformat() if membership.starts_at else None,
                "expires_at": membership.expires_at.isoformat() if membership.expires_at else None,
            }

        elif txn.type == TransactionType.booking:
            await self._activate_booking(txn, now)
            result["booking_id"] = txn.reference_id

        await self.db.flush()
        # CRITICAL: Commit payment data NOW — don't lose successful payments
        await self.db.commit()
        logger.info("payment_success", txn_id=txn.id, type=txn.type.value, user_id=txn.user_id)

        # Push real-time payment status to user
        import asyncio
        from app.core.websocket import ws_manager
        asyncio.create_task(ws_manager.send_to_user(txn.user_id, "payment_update", {
            "transaction_id": txn.id,
            "status": "success",
            "type": txn.type.value,
        }))

        return result

    async def _process_failure(self, txn, reason: str, now: datetime) -> dict:
        await self.txn_dao.update(
            txn.id,
            status=TransactionStatus.failed,
            completed_at=now,
            provider_data={"failure_reason": reason},
        )

        if txn.type == TransactionType.booking and txn.reference_id:
            await self.booking_dao.update(txn.reference_id, status=BookingStatus.cancelled)

        await self.db.flush()
        logger.warning("payment_failed", txn_id=txn.id, type=txn.type.value, reason=reason)

        # Push real-time payment failure to user
        import asyncio
        from app.core.websocket import ws_manager
        asyncio.create_task(ws_manager.send_to_user(txn.user_id, "payment_update", {
            "transaction_id": txn.id,
            "status": "failed",
            "type": txn.type.value,
        }))

        return {"transaction_id": txn.id, "status": "failed", "type": txn.type.value}

    async def _activate_membership(self, txn, now: datetime) -> None:
        plan = await self.plan_dao.get_by_key(txn.reference_id)
        expires_at = None
        if plan and plan.duration_days:
            expires_at = now + timedelta(days=plan.duration_days)

        await self.membership_dao.upsert(
            user_id=txn.user_id,
            plan_key=txn.reference_id,
            transaction_id=txn.id,
            starts_at=now,
            expires_at=expires_at,
            is_active=True,
        )

        # Update kopartner_profile.membership_paid + profile_activated
        from app.modules.user.models import KoPartnerProfile
        await self.db.execute(
            update(KoPartnerProfile)
            .where(KoPartnerProfile.user_id == txn.user_id)
            .values(membership_paid=True, profile_activated=True)
        )

        logger.info("membership_activated", user_id=txn.user_id, plan=txn.reference_id)

    async def _activate_booking(self, txn, now: datetime) -> None:
        booking_id = txn.reference_id
        booking = await self.booking_dao.get_by_id(booking_id)
        if not booking:
            return

        await self.booking_dao.update(booking_id, status=BookingStatus.pending)

        # Notify KoPartner
        client_profile = await self.profile_dao.get_by_user_id(txn.user_id)
        client_name = client_profile.name if client_profile else "A user"
        kopartner = await self.user_dao.get_by_id(booking.kopartner_id)

        await self.notif_service.send(
            user_id=booking.kopartner_id,
            type="booking_created",
            title="New Booking Request",
            body=f"{client_name} wants to book you on {booking.preferred_date} at {booking.preferred_time}.",
            link=f"/bookings/{booking_id}",
            metadata={"booking_id": booking_id, "client_name": client_name},
            channels=["sms", "email"],
            recipient_phone=kopartner.phone if kopartner else None,
            recipient_email=kopartner.email if kopartner else None,
        )

        logger.info("booking_activated", booking_id=booking_id, user_id=txn.user_id)

    # ── Transaction history ───────────────────────────────────────────────────

    async def list_transactions(self, user: User, type_filter, status_filter, page, page_size) -> dict:
        offset = (page - 1) * page_size
        txns = await self.txn_dao.list_for_user(user.id, type_filter, status_filter, offset, page_size)
        total = await self.txn_dao.count_for_user(user.id, type_filter, status_filter)
        return {"transactions": list(txns), "total": total, "page": page, "page_size": page_size}

    async def get_transaction(self, user: User, txn_id: str) -> dict:
        txn = await self.txn_dao.get_by_id(txn_id)
        if not txn or txn.user_id != user.id:
            raise NotFoundError("Transaction not found", error_code="TRANSACTION_NOT_FOUND")
        return txn

    # ── Service Payment (pay first, book later) ───────────────────────────────

    async def create_service_payment(self, user: User, services: list) -> dict:
        """
        User pays for services upfront. No KoPartner selected yet.
        After payment success, user gets a 'credit' they can use to book any KoPartner.
        """
        from app.modules.services.dao import ServiceCatalogDAO
        catalog_dao = ServiceCatalogDAO(self.db)

        if not services:
            raise BadRequestError("Select at least one service", error_code="NO_SERVICES")

        # Validate and calculate total
        validated = []
        total_amount = 0
        for svc in services:
            key = svc.get("service_key")
            catalog_entry = await catalog_dao.get_by_key(key)
            if not catalog_entry:
                raise BadRequestError(f"Invalid service: {key}", error_code="INVALID_SERVICE_KEY")
            rate = catalog_entry.default_rate
            validated.append({"service_key": key, "name": catalog_entry.name, "rate": rate})
            total_amount += rate

        # Add GST
        total_with_gst = round(total_amount * 1.18, 2)

        now = datetime.utcnow()

        # Create transaction (reference_id = NULL means unused credit)
        txn = await self.txn_dao.create(
            user_id=user.id,
            type=TransactionType.booking,
            amount=Decimal(str(total_with_gst)),
            reference_id=None,  # No booking yet — this is a credit
            expires_at=now + timedelta(hours=PAYMENT_EXPIRY_HOURS),
            provider_data={"services": validated, "type": "service_credit"},
        )
        await self.db.flush()

        # Create Cashfree order
        order_id = f"KP_SVC_{txn.id[:8]}"
        return_url = f"{settings.FRONTEND_URL}/payment-status?order_id={order_id}"

        try:
            cf_response = await cashfree.create_order(
                order_id=order_id,
                amount=float(total_with_gst),
                customer_id=user.id,
                customer_phone=user.phone,
                customer_email=user.email or "",
                return_url=return_url,
            )
        except Exception as e:
            await self.txn_dao.update(txn.id, status=TransactionStatus.failed)
            await self.db.flush()
            logger.error("service_payment_order_failed", user_id=user.id, error=str(e))
            raise BadRequestError(f"Payment order creation failed: {str(e)}", error_code="PAYMENT_ORDER_FAILED")

        await self.txn_dao.update(txn.id, provider_order_id=order_id)
        await self.db.flush()

        logger.info("service_payment_created", user_id=user.id, order_id=order_id, services=len(validated))

        return {
            "transaction_id": txn.id,
            "order_id": order_id,
            "payment_session_id": cf_response.get("payment_session_id"),
            "amount": float(total_with_gst),
            "services": validated,
            "environment": settings.CASHFREE_ENVIRONMENT,
        }

    async def get_service_credits(self, user: User) -> list:
        """Get all service credits — both unused and used."""
        from sqlalchemy import select, and_
        from app.modules.payment.models import Transaction as TxnModel

        result = await self.db.execute(
            select(TxnModel).where(
                and_(
                    TxnModel.user_id == user.id,
                    TxnModel.type == TransactionType.booking,
                    TxnModel.status == TransactionStatus.success,
                )
            ).order_by(TxnModel.created_at.desc())
        )
        txns = result.scalars().all()

        credits = []
        for t in txns:
            services = []
            if t.provider_data and isinstance(t.provider_data, dict):
                services = t.provider_data.get("services", [])
            credits.append({
                "transaction_id": t.id,
                "amount": float(t.amount),
                "services": services,
                "used": t.reference_id is not None,
                "booking_id": t.reference_id,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            })
        return credits

    async def assign_booking(self, user: User, data: dict) -> dict:
        """
        Assign a paid service credit to a KoPartner — creates the actual booking.
        """
        from app.modules.services.models import Booking, BookingStatus
        from app.modules.services.dao import BookingDAO
        from app.modules.user.dao import KoPartnerProfileDAO

        txn_id = data.get("transaction_id")
        kopartner_id = data.get("kopartner_id")
        preferred_date = data.get("preferred_date", "")
        preferred_time = data.get("preferred_time", "")
        notes = data.get("notes")

        # Validate transaction is an unused credit
        txn = await self.txn_dao.get_by_id(txn_id)
        if not txn or txn.user_id != user.id:
            raise NotFoundError("Credit not found", error_code="CREDIT_NOT_FOUND")
        if txn.status != TransactionStatus.success:
            raise BadRequestError("This payment is not successful", error_code="PAYMENT_NOT_SUCCESS")
        if txn.reference_id is not None:
            raise BadRequestError("This credit has already been used", error_code="CREDIT_ALREADY_USED")

        # Validate KoPartner
        kp_dao = KoPartnerProfileDAO(self.db)
        kp = await kp_dao.get_by_user_id(kopartner_id)
        if not kp or not kp.profile_activated or not kp.membership_paid:
            raise NotFoundError("KoPartner not available", error_code="KOPARTNER_NOT_FOUND")

        # Get services from the credit
        services = []
        if txn.provider_data and isinstance(txn.provider_data, dict):
            services = txn.provider_data.get("services", [])

        # Validate KoPartner offers at least one of the paid services
        kp_service_keys = set(s.get("service_key", "") for s in (kp.services or []))
        paid_service_keys = set(s.get("service_key", "") for s in services)
        matching = paid_service_keys & kp_service_keys
        if not matching:
            raise BadRequestError(
                "This KoPartner doesn't offer any of your paid services",
                error_code="SERVICE_NOT_OFFERED"
            )

        # Create booking
        now = datetime.utcnow()
        booking_dao = BookingDAO(self.db)
        booking = await booking_dao.create(
            client_id=user.id,
            kopartner_id=kopartner_id,
            selected_services=[s for s in services if s.get("service_key") in matching],
            preferred_date=preferred_date,
            preferred_time=preferred_time,
            notes=notes,
            payout_amount=sum(s.get("rate", 0) for s in services if s.get("service_key") in matching),
            status=BookingStatus.pending,
            expires_at=now + timedelta(hours=48),
        )

        # Mark credit as used
        await self.txn_dao.update(txn_id, reference_id=booking.id)
        await self.db.flush()

        # Notify KoPartner
        from app.modules.notification.service import NotificationService
        from app.modules.user.dao import ProfileDAO
        from app.modules.auth.dao import UserDAO

        notif_service = NotificationService(self.db)
        profile_dao = ProfileDAO(self.db)
        user_dao = UserDAO(self.db)

        client_profile = await profile_dao.get_by_user_id(user.id)
        client_name = client_profile.name if client_profile else "A user"
        kopartner_user = await user_dao.get_by_id(kopartner_id)

        await notif_service.send(
            user_id=kopartner_id,
            type="booking_created",
            title="New Booking Request",
            body=f"{client_name} wants to book you on {preferred_date} at {preferred_time}.",
            link=f"/bookings",
            metadata={"booking_id": booking.id},
            channels=["sms", "email"],
            recipient_phone=kopartner_user.phone if kopartner_user else None,
            recipient_email=kopartner_user.email if kopartner_user else None,
        )

        logger.info("booking_assigned", booking_id=booking.id, txn_id=txn_id, kopartner_id=kopartner_id)

        return {
            "booking_id": booking.id,
            "status": "pending",
            "kopartner_id": kopartner_id,
            "services": [s for s in services if s.get("service_key") in matching],
        }
