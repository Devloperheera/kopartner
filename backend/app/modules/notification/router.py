"""Notification router."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.auth.models import User
from app.modules.notification.controller import NotificationController

router = APIRouter(prefix="/notifications", tags=["notifications"])


def get_controller(db: AsyncSession = Depends(get_db)) -> NotificationController:
    return NotificationController(db)


@router.get("")
async def list_notifications(
    is_read: Optional[bool] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    ctrl: NotificationController = Depends(get_controller),
):
    return await ctrl.list_notifications(current_user, is_read, page, page_size)


@router.get("/unread-count")
async def unread_count(
    current_user: User = Depends(get_current_user),
    ctrl: NotificationController = Depends(get_controller),
):
    return await ctrl.get_unread_count(current_user)


@router.post("/{notification_id}/read")
async def mark_read(
    notification_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: NotificationController = Depends(get_controller),
):
    return await ctrl.mark_read(current_user, notification_id)


@router.post("/read-all")
async def mark_all_read(
    current_user: User = Depends(get_current_user),
    ctrl: NotificationController = Depends(get_controller),
):
    return await ctrl.mark_all_read(current_user)
