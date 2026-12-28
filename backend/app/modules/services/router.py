"""Booking/services router."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.auth.models import User
from app.modules.services.controller import BookingController
from app.modules.services.schemas import RejectBookingRequest, CompleteBookingRequest

router = APIRouter(tags=["bookings"])


def get_controller(db: AsyncSession = Depends(get_db)) -> BookingController:
    return BookingController(db)


@router.get("/services")
async def list_services(ctrl: BookingController = Depends(get_controller)):
    return await ctrl.list_services()


@router.get("/bookings/my")
async def list_bookings(
    role: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    ctrl: BookingController = Depends(get_controller),
):
    return await ctrl.list_bookings(current_user, role, status, page, page_size)


@router.get("/bookings/{booking_id}")
async def get_booking(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: BookingController = Depends(get_controller),
):
    return await ctrl.get_booking(current_user, booking_id)


@router.post("/bookings/{booking_id}/accept")
async def accept_booking(
    booking_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: BookingController = Depends(get_controller),
):
    return await ctrl.accept_booking(current_user, booking_id)


@router.post("/bookings/{booking_id}/reject")
async def reject_booking(
    booking_id: str,
    data: RejectBookingRequest,
    current_user: User = Depends(get_current_user),
    ctrl: BookingController = Depends(get_controller),
):
    return await ctrl.reject_booking(current_user, booking_id, data)


@router.post("/bookings/{booking_id}/complete")
async def complete_booking(
    booking_id: str,
    data: CompleteBookingRequest,
    current_user: User = Depends(get_current_user),
    ctrl: BookingController = Depends(get_controller),
):
    return await ctrl.complete_booking(current_user, booking_id, data)
