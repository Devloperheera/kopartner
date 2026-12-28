"""
Auth controller — thin layer between router and service.
Handles request extraction, calls service, shapes response.
"""
from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success, created
from app.modules.auth.schemas import (
    RegisterRequest, LoginRequest, LoginOTPRequest, RefreshRequest, LogoutRequest,
    SendOTPRequest, VerifyPhoneRequest, ForgotPasswordRequest,
    ResetPasswordRequest, ChangePasswordRequest,
    UserPublic, AuthResponse,
)
from app.modules.auth.service import AuthService
from app.modules.user.service import UserService
from app.modules.auth.models import User


class AuthController:
    def __init__(self, db: AsyncSession):
        self.service = AuthService(db)
        self.user_service = UserService(db)

    async def _build_full_user_data(self, user):
        """Build full user response (same as GET /user/me)."""
        from app.modules.user.schemas import ProfileOut, KoPartnerProfileOut, DocumentOut
        data = await self.user_service.get_full_profile(user)
        return {
            "user": {
                "id": user.id,
                "phone": user.phone,
                "email": user.email,
                "role": user.role.value,
                "is_active": user.is_active,
                "is_email_verified": user.is_email_verified,
                "is_phone_verified": user.is_phone_verified,
                "terms_accepted": user.terms_accepted_at is not None,
                "terms_accepted_at": user.terms_accepted_at.isoformat() if user.terms_accepted_at else None,
                "created_at": user.created_at.isoformat(),
                "last_login": user.last_login.isoformat() if user.last_login else None,
            },
            "profile": ProfileOut.model_validate(data["profile"]).model_dump() if data["profile"] else None,
            "kopartner_profile": KoPartnerProfileOut.model_validate(data["kopartner_profile"]).model_dump() if data["kopartner_profile"] else None,
            "documents": [DocumentOut.model_validate(d).model_dump() for d in data["documents"]],
        }

    async def register(self, data: RegisterRequest, request: Request):
        result = await self.service.register(
            phone=data.phone,
            email=str(data.email),
            password=data.password,
            name=data.name,
            city=data.city,
            pincode=data.pincode,
            gender=data.gender,
            role_preference=data.role_preference,
        )
        # Build full user data — but don't let it crash registration
        try:
            user_data = await self._build_full_user_data(result["user"])
        except Exception:
            # Fallback: return minimal user data if full profile fetch fails
            user_data = {"user": UserPublic.model_validate(result["user"]).model_dump(), "profile": None, "kopartner_profile": None, "documents": []}

        return created(
            data={
                **user_data,
                "access_token": result["access_token"],
                "refresh_token": result["refresh_token"],
                "token_type": "bearer",
            },
            message="Registration successful.",
        )

    async def login(self, data: LoginRequest, request: Request):
        user_agent = request.headers.get("user-agent", "")
        ip = request.client.host if request.client else ""
        result = await self.service.login(
            identifier=data.identifier,
            password=data.password,
            user_agent=user_agent,
            ip=ip,
        )
        try:
            user_data = await self._build_full_user_data(result["user"])
        except Exception:
            user_data = {"user": UserPublic.model_validate(result["user"]).model_dump(), "profile": None, "kopartner_profile": None, "documents": []}

        return success(
            data={
                **user_data,
                "access_token": result["access_token"],
                "refresh_token": result["refresh_token"],
                "token_type": "bearer",
            }
        )

    async def login_otp(self, data: LoginOTPRequest, request: Request):
        user_agent = request.headers.get("user-agent", "")
        ip = request.client.host if request.client else ""
        result = await self.service.login_with_otp(
            phone=data.phone, otp_code=data.otp,
            user_agent=user_agent, ip=ip,
        )
        user_data = await self._build_full_user_data(result["user"])
        return success(
            data={
                **user_data,
                "access_token": result["access_token"],
                "refresh_token": result["refresh_token"],
                "token_type": "bearer",
            }
        )

    async def logout(self, data: LogoutRequest):
        await self.service.logout(data.refresh_token)
        return success(message="Logged out successfully")

    async def refresh(self, data: RefreshRequest):
        new_access_token = await self.service.refresh_access_token(data.refresh_token)
        return success(
            data={"access_token": new_access_token, "token_type": "bearer"}
        )

    async def send_otp(self, data: SendOTPRequest):
        expires_in = await self.service.send_otp(data.value, data.identifier_type)
        return success(
            data={"expires_in_seconds": expires_in},
            message="OTP sent successfully",
        )

    async def verify_phone(self, data: VerifyPhoneRequest, current_user: User):
        user = await self.service.verify_phone(current_user, data.otp)
        return success(
            data=UserPublic.model_validate(user).model_dump(),
            message="Phone verified successfully",
        )

    async def verify_email_otp(self, data: VerifyPhoneRequest, current_user: User):
        user = await self.service.verify_email_otp(current_user, data.otp)
        return success(
            data=UserPublic.model_validate(user).model_dump(),
            message="Email verified successfully",
        )

    async def verify_email(self, token: str):
        from fastapi.responses import RedirectResponse
        from app.core.config import settings

        success_flag = await self.service.verify_email_token(token)
        status = "success" if success_flag else "expired"
        return RedirectResponse(
            url=f"{settings.FRONTEND_URL}/verify-email?status={status}"
        )

    async def forgot_password(self, data: ForgotPasswordRequest):
        await self.service.forgot_password(data.identifier)
        return success(message="If an account exists, an OTP has been sent.")

    async def reset_password(self, data: ResetPasswordRequest):
        await self.service.reset_password(data.identifier, data.otp, data.new_password)
        return success(message="Password reset successfully. Please log in.")

    async def change_password(self, data: ChangePasswordRequest, current_user: User):
        await self.service.change_password(current_user, data.old_password, data.new_password)
        return success(message="Password changed successfully")
