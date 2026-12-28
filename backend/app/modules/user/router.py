"""
User module router.
"""
from typing import Optional

from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.auth.models import User
from app.modules.user.controller import UserController
from app.modules.user.schemas import ProfileUpdate, KoPartnerUpgradeRequest

router = APIRouter(prefix="/user", tags=["user"])


def get_controller(db: AsyncSession = Depends(get_db)) -> UserController:
    return UserController(db)


# ── Me ────────────────────────────────────────────────────────────────────────

@router.post("/me/accept-terms")
async def accept_terms(
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.accept_terms(current_user)


@router.get("/me")
async def get_me(
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.get_me(current_user)


@router.put("/me/profile")
async def update_profile(
    data: ProfileUpdate,
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.update_profile(current_user, data)


@router.post("/me/photo")
async def update_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.update_photo(current_user, file)


@router.delete("/me/photo")
async def delete_photo(
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.delete_photo(current_user)


@router.post("/me/kopartner-upgrade")
async def kopartner_upgrade(
    data: KoPartnerUpgradeRequest,
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.kopartner_upgrade(current_user, data)


# ── Documents ─────────────────────────────────────────────────────────────────

@router.get("/me/documents")
async def get_documents(
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.get_documents(current_user)


@router.post("/me/documents", status_code=201)
async def upload_document(
    doc_type_key: str = Form(...),
    label: Optional[str] = Form(None),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.upload_document(current_user, doc_type_key, file, label)


@router.get("/me/documents/{document_id}")
async def get_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.get_document(current_user, document_id)


@router.put("/me/documents/{document_id}")
async def update_document(
    document_id: str,
    label: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.update_document(current_user, document_id, label, file)


@router.delete("/me/documents/{document_id}")
async def delete_document(
    document_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.delete_document(current_user, document_id)


# ── Public profile ────────────────────────────────────────────────────────────

@router.get("/{user_id}")
async def get_public_profile(
    user_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: UserController = Depends(get_controller),
):
    return await ctrl.get_public_profile(user_id, current_user)
