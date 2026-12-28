"""
Auth router — FastAPI route definitions with rate limiting.
"""
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.ext.asyncio import AsyncSession
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.core.database import get_db
from app.core.config import settings
from app.core.security import get_current_user
from app.modules.auth.controller import AuthController
from app.modules.auth.schemas import (
    RegisterRequest, LoginRequest, LoginOTPRequest, RefreshRequest, LogoutRequest,
    SendOTPRequest, VerifyPhoneRequest, ForgotPasswordRequest,
    ResetPasswordRequest, ChangePasswordRequest,
)
from app.modules.auth.models import User

router = APIRouter(prefix="/auth", tags=["auth"])
limiter = Limiter(key_func=get_remote_address, enabled=False)


def get_controller(db: AsyncSession = Depends(get_db)) -> AuthController:
    return AuthController(db)


@router.post("/register", status_code=201)
@limiter.limit("5/hour")
async def register(
    request: Request,
    data: RegisterRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.register(data, request)


@router.post("/login")
@limiter.limit("10/15minutes")
async def login(
    request: Request,
    data: LoginRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.login(data, request)


@router.post("/login-otp")
@limiter.limit("10/15minutes")
async def login_otp(
    request: Request,
    data: LoginOTPRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.login_otp(data, request)


@router.post("/logout")
async def logout(
    data: LogoutRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.logout(data)


@router.post("/refresh")
@limiter.limit("30/15minutes")
async def refresh(
    request: Request,
    data: RefreshRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.refresh(data)


@router.post("/send-otp")
@limiter.limit("3/10minutes")
async def send_otp(
    request: Request,
    data: SendOTPRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.send_otp(data)


@router.post("/verify-phone")
async def verify_phone(
    data: VerifyPhoneRequest,
    current_user: User = Depends(get_current_user),
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.verify_phone(data, current_user)


@router.post("/verify-email-otp")
async def verify_email_otp(
    data: VerifyPhoneRequest,
    current_user: User = Depends(get_current_user),
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.verify_email_otp(data, current_user)


@router.get("/verify-email")
async def verify_email(
    token: str = Query(..., description="Email verification token from magic link"),
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.verify_email(token)


@router.post("/forgot-password")
@limiter.limit("3/hour")
async def forgot_password(
    request: Request,
    data: ForgotPasswordRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.forgot_password(data)


@router.post("/reset-password")
@limiter.limit("5/hour")
async def reset_password(
    request: Request,
    data: ResetPasswordRequest,
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.reset_password(data)


@router.post("/change-password")
async def change_password(
    data: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    ctrl: AuthController = Depends(get_controller),
):
    return await ctrl.change_password(data, current_user)
