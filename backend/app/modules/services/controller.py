"""Booking controller."""
from typing import Optional
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success, created
from app.modules.auth.models import User
from app.modules.services.service import BookingService
from app.modules.services.schemas import (
    CreateBookingRequest, RejectBookingRequest, CompleteBookingRequest,
    BookingOut, BookingDetailOut, BookingPartyOut, ServiceCatalogOut,
)
from app.modules.user.dao import ProfileDAO


class BookingController:
    def __init__(self, db: AsyncSession):
        self.service = BookingService(db)
        self.profile_dao = ProfileDAO(db)

    async def create_booking(self, current_user: User, data: CreateBookingRequest):
        booking = await self.service.create_booking(current_user, data)
        return created(
            data=BookingOut.model_validate(booking).model_dump(),
            message="Booking request sent. KoPartner will respond within 48 hours.",
        )

    async def list_bookings(self, current_user: User, role: Optional[str], status: Optional[str], page: int, page_size: int):
        statuses = [s.strip() for s in status.split(",")] if status else None
        data = await self.service.list_bookings(current_user, role, statuses, page, page_size)

        # Enrich bookings with client/kopartner names
        bookings_out = []
        for b in data["bookings"]:
            out = BookingOut.model_validate(b).model_dump()
            client_profile = await self.profile_dao.get_by_user_id(b.client_id)
            kp_profile = await self.profile_dao.get_by_user_id(b.kopartner_id)
            
            # checking if booking is accepted or not
            is_accepted = b.status == "accepted"

            if client_profile:
                client_user = client_profile.user
                out["client_info"] = {
                    "name": client_profile.name,
                    "gender": client_profile.gender,
                    "city": client_profile.city,
                    "pincode": client_profile.pincode,
                    "birth_year": client_profile.birth_year,
                    "bio": client_profile.bio,
                    "hobbies": client_profile.hobbies,   
                    "profile_photo": client_profile.profile_photo,   
                    "phone": client_user.phone if (client_user and is_accepted) else None,
                    "email": client_user.email if (client_user and is_accepted) else None,
                }
            if kp_profile:
                kp_user = kp_profile.user
                out['kopartner_info'] = {
                    "name": kp_profile.name,
                    "gender": kp_profile.gender,
                    "city": kp_profile.city,
                    "pincode": kp_profile.pincode,
                    "birth_year": kp_profile.birth_year,
                    "bio": kp_profile.bio,
                    "hobbies": kp_profile.hobbies,   
                    "profile_photo": kp_profile.profile_photo,   
                    "phone": kp_user.phone if (kp_user and is_accepted) else None,
                    "email": kp_user.email if (kp_user and  is_accepted) else None,
                }
            bookings_out.append(out)

        return success(data={
            "bookings": bookings_out,
            "total": data["total"],
            "page": data["page"],
            "page_size": data["page_size"],
        })

    async def get_booking(self, current_user: User, booking_id: str):
        booking = await self.service.get_booking(current_user, booking_id)
        out = BookingOut.model_validate(booking).model_dump()

        # Attach party info
        client_profile = await self.profile_dao.get_by_user_id(booking.client_id)
        kp_profile = await self.profile_dao.get_by_user_id(booking.kopartner_id)
        out["client"] = {
            "id": booking.client_id,
            "name": client_profile.name if client_profile else None,
            "profile_photo": client_profile.profile_photo if client_profile else None,
        }
        out["kopartner"] = {
            "id": booking.kopartner_id,
            "name": kp_profile.name if kp_profile else None,
            "profile_photo": kp_profile.profile_photo if kp_profile else None,
        }
        return success(data=out)

    async def accept_booking(self, current_user: User, booking_id: str):
        booking = await self.service.accept_booking(current_user, booking_id)
        return success(data=BookingOut.model_validate(booking).model_dump(), message="Booking accepted.")

    async def reject_booking(self, current_user: User, booking_id: str, data: RejectBookingRequest):
        booking = await self.service.reject_booking(current_user, booking_id, data)
        return success(data=BookingOut.model_validate(booking).model_dump(), message="Booking rejected.")

    async def complete_booking(self, current_user: User, booking_id: str, data: CompleteBookingRequest):
        booking = await self.service.complete_booking(current_user, booking_id, data)
        return success(data=BookingOut.model_validate(booking).model_dump(), message="Booking completed. Thank you for your review!")

    async def list_services(self):
        services = await self.service.list_services()
        return success(data={
            "services": [ServiceCatalogOut.model_validate(s).model_dump() for s in services]
        })
