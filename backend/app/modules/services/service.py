"""Booking service — business logic."""
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import update

from app.core.exceptions import BadRequestError, NotFoundError, ForbiddenError
from app.core.logger import get_logger
from app.core.websocket import ws_manager
from app.modules.auth.models import User, UserRole
from app.modules.auth.dao import UserDAO
from app.modules.user.dao import ProfileDAO, KoPartnerProfileDAO
from app.modules.services.dao import BookingDAO, ServiceCatalogDAO
from app.modules.services.models import BookingStatus
from app.modules.services.schemas import CreateBookingRequest, RejectBookingRequest, CompleteBookingRequest
from app.modules.notification.service import NotificationService

logger = get_logger(__name__)

BOOKING_EXPIRY_HOURS = 48


class BookingService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.booking_dao = BookingDAO(db)
        self.catalog_dao = ServiceCatalogDAO(db)
        self.user_dao = UserDAO(db)
        self.profile_dao = ProfileDAO(db)
        self.kp_dao = KoPartnerProfileDAO(db)
        self.notif_service = NotificationService(db)

    # ── Create booking ────────────────────────────────────────────────────────

    async def create_booking(self, client: User, data: CreateBookingRequest) -> dict:
        # Validate client eligibility
        profile = await self.profile_dao.get_by_user_id(client.id)
        if not profile or not profile.profile_completed:
            raise BadRequestError("Complete your profile before booking", error_code="PROFILE_INCOMPLETE")
        if not client.is_phone_verified:
            raise BadRequestError("Verify your phone number before booking", error_code="PHONE_NOT_VERIFIED")
        if not client.is_email_verified:
            raise BadRequestError("Verify your email before booking", error_code="EMAIL_NOT_VERIFIED")

        # Cannot book self
        if data.kopartner_id == client.id:
            raise BadRequestError("Cannot book yourself", error_code="CANNOT_BOOK_SELF")

        # Validate KoPartner eligibility
        kopartner = await self.user_dao.get_by_id(data.kopartner_id)
        if not kopartner or kopartner.role != UserRole.kopartner or not kopartner.is_active:
            raise NotFoundError("KoPartner not found or not available", error_code="KOPARTNER_NOT_FOUND")

        kp_profile = await self.kp_dao.get_by_user_id(data.kopartner_id)
        if not kp_profile or not kp_profile.profile_activated:
            raise NotFoundError("KoPartner not found or not available", error_code="KOPARTNER_NOT_FOUND")

        # Get KoPartner's offered service keys
        kp_service_keys = set()
        if kp_profile.services:
            for s in kp_profile.services:
                kp_service_keys.add(s.get("service_key", ""))

        # Validate services and calculate payout
        selected = []
        total_payout = 0
        for svc in data.selected_services:
            catalog_entry = await self.catalog_dao.get_by_key(svc.service_key)
            if not catalog_entry:
                raise BadRequestError(f"Invalid service: {svc.service_key}", error_code="INVALID_SERVICE_KEY")
            # Check if KoPartner offers this service
            if svc.service_key not in kp_service_keys:
                raise BadRequestError(
                    f"This KoPartner does not offer '{catalog_entry.name}'",
                    error_code="SERVICE_NOT_OFFERED"
                )
            rate = catalog_entry.default_rate
            selected.append({"service_key": svc.service_key, "rate": rate})
            total_payout += rate

        # Create booking
        now = datetime.utcnow()
        booking = await self.booking_dao.create(
            client_id=client.id,
            kopartner_id=data.kopartner_id,
            selected_services=selected,
            preferred_date=data.preferred_date,
            preferred_time=data.preferred_time,
            notes=data.notes,
            payout_amount=total_payout,
            expires_at=now + timedelta(hours=BOOKING_EXPIRY_HOURS),
        )
        await self.db.flush()

        # Notify KoPartner (fire-and-forget)
        client_profile = await self.profile_dao.get_by_user_id(client.id)
        client_name = client_profile.name if client_profile else "A user"
        await self.notif_service.send(
            user_id=data.kopartner_id,
            type="booking_created",
            title="New Booking Request",
            body=f"{client_name} wants to book you on {data.preferred_date} at {data.preferred_time}.",
            link=f"/bookings/{booking.id}",
            metadata={"booking_id": booking.id, "client_name": client_name},
            channels=["sms", "email"],
            recipient_phone=kopartner.phone,
            recipient_email=kopartner.email,
        )

        logger.info("booking_created", booking_id=booking.id, client_id=client.id, kopartner_id=data.kopartner_id)
        return booking

    # ── List bookings ─────────────────────────────────────────────────────────

    async def list_bookings(
        self, user: User, role: Optional[str], statuses: Optional[list[str]], page: int, page_size: int
    ) -> dict:
        offset = (page - 1) * page_size
        bookings = await self.booking_dao.list_for_user(user.id, role, statuses, offset, page_size)
        total = await self.booking_dao.count_for_user(user.id, role, statuses)
        return {"bookings": list(bookings), "total": total, "page": page, "page_size": page_size}

    # ── Get single booking ────────────────────────────────────────────────────

    async def get_booking(self, user: User, booking_id: str) -> dict:
        booking = await self.booking_dao.get_by_id(booking_id)
        if not booking or (booking.client_id != user.id and booking.kopartner_id != user.id):
            raise NotFoundError("Booking not found", error_code="BOOKING_NOT_FOUND")
        # Lazy expiry check
        from app.modules.scheduler.lazy_checks import check_booking_expiry
        await check_booking_expiry(self.db, booking)
        return booking

    # ── Accept booking ────────────────────────────────────────────────────────

    async def accept_booking(self, user: User, booking_id: str) -> dict:
        booking = await self.booking_dao.get_by_id(booking_id)
        if not booking:
            raise NotFoundError("Booking not found", error_code="BOOKING_NOT_FOUND")
        if booking.kopartner_id != user.id:
            raise ForbiddenError("Not authorized", error_code="NOT_BOOKING_KOPARTNER")
        if booking.status != BookingStatus.pending:
            raise BadRequestError("Booking is not pending", error_code="INVALID_STATUS_TRANSITION")

        booking = await self.booking_dao.update(
            booking_id, status=BookingStatus.accepted, accepted_at=datetime.utcnow()
        )
        await self.db.flush()

        # Notify client
        kp_profile = await self.profile_dao.get_by_user_id(user.id)
        kp_name = kp_profile.name if kp_profile else "Your KoPartner"
        client = await self.user_dao.get_by_id(booking.client_id)
        await self.notif_service.send(
            user_id=booking.client_id,
            type="booking_accepted",
            title="Booking Accepted",
            body=f"{kp_name} accepted your booking for {booking.preferred_date}.",
            link=f"/bookings/{booking.id}",
            metadata={"booking_id": booking.id},
            channels=["sms", "email"],
            recipient_phone=client.phone if client else None,
            recipient_email=client.email if client else None,
        )

        logger.info("booking_accepted", booking_id=booking_id)
        # Push real-time booking update to client
        import asyncio
        asyncio.create_task(ws_manager.send_to_user(booking.client_id, "booking_update", {
            "booking_id": booking_id,
            "status": "accepted",
        }))
        return booking

    # ── Reject booking ────────────────────────────────────────────────────────

    async def reject_booking(self, user: User, booking_id: str, data: RejectBookingRequest) -> dict:
        booking = await self.booking_dao.get_by_id(booking_id)
        if not booking:
            raise NotFoundError("Booking not found", error_code="BOOKING_NOT_FOUND")
        if booking.kopartner_id != user.id:
            raise ForbiddenError("Not authorized", error_code="NOT_BOOKING_KOPARTNER")
        if booking.status != BookingStatus.pending:
            raise BadRequestError("Booking is not pending", error_code="INVALID_STATUS_TRANSITION")

        booking = await self.booking_dao.update(
            booking_id, status=BookingStatus.rejected, rejection_reason=data.reason
        )
        await self.db.flush()

        # Restore service credit — set reference_id back to NULL on the transaction
        from sqlalchemy import update as sa_update
        from app.modules.payment.models import Transaction, TransactionStatus, TransactionType
        await self.db.execute(
            sa_update(Transaction).where(
                Transaction.reference_id == booking_id,
                Transaction.type == TransactionType.booking,
                Transaction.status == TransactionStatus.success,
            ).values(reference_id=None)
        )
        await self.db.flush()
        logger.info("credit_restored", booking_id=booking_id, client_id=booking.client_id)

        # Notify client
        kp_profile = await self.profile_dao.get_by_user_id(user.id)
        kp_name = kp_profile.name if kp_profile else "The KoPartner"
        client = await self.user_dao.get_by_id(booking.client_id)
        await self.notif_service.send(
            user_id=booking.client_id,
            type="booking_rejected",
            title="Booking Declined",
            body=f"{kp_name} declined your booking. Reason: {data.reason}",
            link=f"/bookings/{booking.id}",
            metadata={"booking_id": booking.id, "reason": data.reason},
            channels=["sms", "email"],
            recipient_phone=client.phone if client else None,
            recipient_email=client.email if client else None,
        )

        logger.info("booking_rejected", booking_id=booking_id, reason=data.reason)
        # Push real-time booking update to client
        import asyncio
        asyncio.create_task(ws_manager.send_to_user(booking.client_id, "booking_update", {
            "booking_id": booking_id,
            "status": "rejected",
            "reason": data.reason,
        }))
        return booking

    # ── Complete booking ──────────────────────────────────────────────────────

    async def complete_booking(self, user: User, booking_id: str, data: CompleteBookingRequest) -> dict:
        booking = await self.booking_dao.get_by_id(booking_id)
        if not booking:
            raise NotFoundError("Booking not found", error_code="BOOKING_NOT_FOUND")
        if booking.client_id != user.id:
            raise ForbiddenError("Not authorized", error_code="NOT_BOOKING_CLIENT")
        if booking.status != BookingStatus.accepted:
            raise BadRequestError("Booking must be accepted before completing", error_code="INVALID_STATUS_TRANSITION")

        now = datetime.utcnow()
        booking = await self.booking_dao.update(
            booking_id,
            status=BookingStatus.completed,
            completed_at=now,
            rating=data.rating,
            review=data.review,
            reviewed_at=now,
        )
        await self.db.flush()

        # Recalculate KoPartner rating
        avg_rating, total_reviews = await self.booking_dao.get_avg_rating(booking.kopartner_id)
        from app.modules.user.models import KoPartnerProfile
        await self.db.execute(
            update(KoPartnerProfile)
            .where(KoPartnerProfile.user_id == booking.kopartner_id)
            .values(rating=avg_rating, total_reviews=total_reviews)
        )
        await self.db.flush()

        # Notify KoPartner (in-app only)
        client_profile = await self.profile_dao.get_by_user_id(user.id)
        client_name = client_profile.name if client_profile else "Client"
        await self.notif_service.send(
            user_id=booking.kopartner_id,
            type="booking_completed",
            title="Booking Completed",
            body=f"{client_name} marked your booking as complete. Rating: {data.rating}/5",
            link=f"/bookings/{booking.id}",
            metadata={"booking_id": booking.id, "rating": data.rating},
        )

        logger.info("booking_completed", booking_id=booking_id, rating=data.rating, kopartner_id=booking.kopartner_id)
        # Push real-time booking update to KoPartner
        import asyncio
        asyncio.create_task(ws_manager.send_to_user(booking.kopartner_id, "booking_update", {
            "booking_id": booking_id,
            "status": "completed",
            "rating": data.rating,
        }))
        return booking

    # ── List services catalog ─────────────────────────────────────────────────

    async def list_services(self) -> list:
        return list(await self.catalog_dao.get_active())
