"""Admin router — all admin endpoints."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.modules.admin.deps import get_current_admin
from app.modules.admin.controller import AdminController
from app.modules.admin.schemas import (
    AdminLoginRequest, UserStatusUpdate, UserEditRequest,
    MembershipActionRequest, PayoutRequest,
)

router = APIRouter(prefix="/admin", tags=["admin"])


def get_controller(db: AsyncSession = Depends(get_db)) -> AdminController:
    return AdminController(db)


# ── Auth ──────────────────────────────────────────────────────────────────────

@router.post("/login")
async def admin_login(data: AdminLoginRequest, ctrl: AdminController = Depends(get_controller)):
    return await ctrl.login(data)


# ── Stats ─────────────────────────────────────────────────────────────────────

@router.get("/stats")
async def get_stats(
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.get_stats()


# ── Users ─────────────────────────────────────────────────────────────────────

@router.get("/users")
async def list_users(
    search: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    is_active: Optional[bool] = Query(None),
    city: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.list_users(search, role, is_active, city, page, page_size)


@router.patch("/users/{user_id}")
async def edit_user(
    user_id: str,
    data: UserEditRequest,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.edit_user(user_id, data)


@router.patch("/users/{user_id}/status")
async def set_user_status(
    user_id: str,
    data: UserStatusUpdate,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.set_user_status(user_id, data)


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.delete_user(user_id)


@router.post("/users/{user_id}/restore")
async def restore_user(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.restore_user(user_id)


@router.get("/users/{user_id}/full")
async def get_user_full(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.get_user_full(user_id)


@router.delete("/users/{user_id}/otps")
async def delete_otp_records(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.delete_otp_records(user_id)


@router.post("/users/{user_id}/revoke-tokens")
async def revoke_all_tokens(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.revoke_all_tokens(user_id)


@router.delete("/users/{user_id}/notifications")
async def delete_notifications(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.delete_notifications(user_id)


# ── KoPartners ────────────────────────────────────────────────────────────────

@router.post("/kopartners/{user_id}/activate")
async def activate_kopartner(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.activate_kopartner(user_id)


@router.post("/kopartners/{user_id}/deactivate")
async def deactivate_kopartner(
    user_id: str,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.deactivate_kopartner(user_id)


@router.post("/kopartners/bulk-activate")
async def bulk_activate_kopartners(
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.bulk_activate_kopartners()


@router.post("/kopartners/{user_id}/membership")
async def manage_membership(
    user_id: str,
    data: MembershipActionRequest,
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.manage_membership(user_id, data)


# ── Bookings ──────────────────────────────────────────────────────────────────

@router.get("/bookings")
async def list_bookings(
    status: Optional[str] = Query(None),
    client_id: Optional[str] = Query(None),
    kopartner_id: Optional[str] = Query(None),
    payout_done: Optional[bool] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.list_bookings(status, client_id, kopartner_id, payout_done, page, page_size)


@router.post("/bookings/{booking_id}/payout")
async def mark_payout(
    booking_id: str,
    data: PayoutRequest = PayoutRequest(),
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.mark_payout(booking_id, data)


# ── Transactions ──────────────────────────────────────────────────────────────

@router.get("/transactions")
async def list_transactions(
    type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    provider: Optional[str] = Query(None),
    user_id: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=100),
    _=Depends(get_current_admin),
    ctrl: AdminController = Depends(get_controller),
):
    return await ctrl.list_transactions(type, status, provider, user_id, page, page_size)


# ── Exports ───────────────────────────────────────────────────────────────────

@router.get("/export/users")
async def export_users(
    _=Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Export all users as CSV."""
    from fastapi.responses import StreamingResponse
    import csv
    import io

    from app.modules.auth.models import User as UserModel
    from app.modules.user.models import Profile as ProfileModel, KoPartnerProfile as KPModel

    result = await db.execute(
        select(UserModel, ProfileModel, KPModel)
        .join(ProfileModel, ProfileModel.user_id == UserModel.id, isouter=True)
        .join(KPModel, KPModel.user_id == UserModel.id, isouter=True)
        .where(UserModel.is_deleted == False)
        .order_by(UserModel.created_at.desc())
    )
    rows = result.all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['ID', 'Phone', 'Email', 'Role', 'Name', 'Gender', 'City', 'Pincode',
                     'Active', 'Phone Verified', 'Email Verified', 'Profile Complete',
                     'Membership Paid', 'Profile Activated', 'Rating', 'Reviews', 'Created At'])

    for user, profile, kp in rows:
        writer.writerow([
            user.id, user.phone, user.email, user.role.value,
            profile.name if profile else '', profile.gender if profile else '',
            profile.city if profile else '', profile.pincode if profile else '',
            user.is_active, user.is_phone_verified, user.is_email_verified,
            profile.profile_completed if profile else False,
            kp.membership_paid if kp else '', kp.profile_activated if kp else '',
            float(kp.rating) if kp else '', kp.total_reviews if kp else '',
            user.created_at.isoformat() if user.created_at else '',
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=users_export.csv"}
    )


@router.get("/export/transactions")
async def export_transactions(
    _=Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Export all transactions as CSV."""
    from fastapi.responses import StreamingResponse
    import csv
    import io

    from app.modules.payment.models import Transaction as TxnModel
    from app.modules.auth.models import User as UserModel
    from app.modules.user.models import Profile as ProfileModel

    result = await db.execute(
        select(TxnModel, UserModel, ProfileModel)
        .join(UserModel, UserModel.id == TxnModel.user_id, isouter=True)
        .join(ProfileModel, ProfileModel.user_id == TxnModel.user_id, isouter=True)
        .order_by(TxnModel.created_at.desc())
    )
    rows = result.all()

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(['ID', 'User Phone', 'User Name', 'Type', 'Amount', 'Status',
                     'Provider', 'Order ID', 'Reference', 'Created At', 'Completed At'])

    for txn, user, profile in rows:
        writer.writerow([
            txn.id, user.phone if user else '', profile.name if profile else '',
            txn.type.value if hasattr(txn.type, 'value') else txn.type,
            float(txn.amount), txn.status.value if hasattr(txn.status, 'value') else txn.status,
            txn.provider, txn.provider_order_id, txn.reference_id,
            txn.created_at.isoformat() if txn.created_at else '',
            txn.completed_at.isoformat() if txn.completed_at else '',
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=transactions_export.csv"}
    )
