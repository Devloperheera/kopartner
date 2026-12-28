"""Admin controller."""
from datetime import datetime, timedelta, timezone

from sqlalchemy.ext.asyncio import AsyncSession
from jose import jwt

from app.core.config import settings
from app.core.responses import success
from app.core.exceptions import UnauthorizedError
from app.modules.admin.service import AdminService
from app.modules.admin.schemas import (
    AdminLoginRequest, UserStatusUpdate, UserEditRequest,
    MembershipActionRequest, PayoutRequest,
)


class AdminController:
    def __init__(self, db: AsyncSession):
        self.service = AdminService(db)

    async def login(self, data: AdminLoginRequest):
        if data.username != settings.ADMIN_USERNAME or data.password != settings.ADMIN_PASSWORD:
            raise UnauthorizedError("Invalid admin credentials")

        # Generate admin JWT (24h expiry)
        payload = {
            "sub": "admin",
            "role": "admin",
            "exp": datetime.now(timezone.utc) + timedelta(hours=24),
            "type": "access",
        }
        token = jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)

        return success(data={"access_token": token, "token_type": "bearer"})

    async def get_stats(self):
        data = await self.service.get_stats()
        return success(data=data)

    async def list_users(self, search, role, is_active, city, page, page_size):
        data = await self.service.list_users(search, role, is_active, city, page, page_size)
        return success(data=data)

    async def edit_user(self, user_id: str, data: UserEditRequest):
        updates = data.model_dump(exclude_none=True)
        if not updates:
            return success(message="No changes")
        await self.service.edit_user(user_id, updates)
        return success(message="User updated")

    async def set_user_status(self, user_id: str, data: UserStatusUpdate):
        await self.service.set_user_status(user_id, data.is_active)
        return success(message=f"User {'activated' if data.is_active else 'deactivated'}")

    async def delete_user(self, user_id: str):
        await self.service.delete_user(user_id)
        return success(message="User deleted")

    async def restore_user(self, user_id: str):
        await self.service.restore_user(user_id)
        return success(message="User restored")

    async def get_user_full(self, user_id: str):
        data = await self.service.get_user_full(user_id)
        return success(data=data)

    async def delete_otp_records(self, user_id: str):
        count = await self.service.delete_otp_records(user_id)
        return success(message=f"Deleted {count} OTP records")

    async def revoke_all_tokens(self, user_id: str):
        count = await self.service.revoke_all_tokens(user_id)
        return success(message=f"Revoked {count} tokens")

    async def delete_notifications(self, user_id: str):
        count = await self.service.delete_notifications(user_id)
        return success(message=f"Deleted {count} notifications")

    async def activate_kopartner(self, user_id: str):
        await self.service.activate_kopartner(user_id)
        return success(message="KoPartner activated")

    async def deactivate_kopartner(self, user_id: str):
        await self.service.deactivate_kopartner(user_id)
        return success(message="KoPartner deactivated")

    async def bulk_activate_kopartners(self):
        count = await self.service.bulk_activate_kopartners()
        return success(message=f"Activated {count} KoPartners", data={"count": count})

    async def manage_membership(self, user_id: str, data: MembershipActionRequest):
        await self.service.manage_membership(user_id, data.plan_key, data.action)
        return success(message=f"Membership {data.action} successful")

    async def list_bookings(self, status, client_id, kopartner_id, payout_done, page, page_size):
        data = await self.service.list_bookings(status, client_id, kopartner_id, payout_done, page, page_size)
        return success(data=data)

    async def mark_payout(self, booking_id: str, data: PayoutRequest):
        await self.service.mark_payout(booking_id, data.payout_amount)
        return success(message="Payout marked as done")

    async def list_transactions(self, type, status, provider, user_id, page, page_size):
        data = await self.service.list_transactions(type, status, provider, user_id, page, page_size)
        return success(data=data)
