"""
User service — all business logic for the user module.
"""
from datetime import datetime, timezone
from typing import Optional

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    BadRequestError, NotFoundError, ForbiddenError, ConflictError,
)
from app.core.logger import get_logger
from app.modules.auth.models import User, UserRole
from app.modules.auth.dao import UserDAO
from app.modules.user.dao import (
    ProfileDAO, KoPartnerProfileDAO, PhotoHistoryDAO,
    DocumentDAO, ServiceCatalogDAO, DocumentTypeConfigDAO,
)
from app.modules.user.models import DocumentStatus
from app.modules.user.schemas import ProfileUpdate, KoPartnerUpgradeRequest, DocumentUpdate
from app.modules.user.utils import (
    validate_photo, validate_document,
    upload_to_s3, delete_from_s3,
    make_photo_s3_key, make_document_s3_key, generate_presigned_url
)

logger = get_logger(__name__)


class UserService:
    def __init__(self, db: AsyncSession):
        self.db = db
        self.user_dao = UserDAO(db)
        self.profile_dao = ProfileDAO(db)
        self.kp_dao = KoPartnerProfileDAO(db)
        self.photo_dao = PhotoHistoryDAO(db)
        self.doc_dao = DocumentDAO(db)
        self.service_catalog_dao = ServiceCatalogDAO(db)
        self.doc_type_dao = DocumentTypeConfigDAO(db)

    # ── POST /user/me/accept-terms ───────────────────────────────────────────

    async def accept_terms(self, user: User) -> None:
        if user.terms_accepted_at:
            return  # Already accepted, no-op
        await self.user_dao.update(user.id, terms_accepted_at=datetime.now(timezone.utc))
        await self.db.flush()
        logger.info("terms_accepted", user_id=user.id)

    # ── GET /user/me ──────────────────────────────────────────────────────────

    async def get_full_profile(self, user: User) -> dict:
        # Always recalculate profile_completed to ensure accuracy
        is_kp = user.role == UserRole.kopartner
        await self.profile_dao.recalculate_completed(user.id, is_kopartner=is_kp)
        await self.db.flush()

        profile = await self.profile_dao.get_by_user_id(user.id)
        kp_profile = await self.kp_dao.get_by_user_id(user.id)
        documents = await self.doc_dao.get_by_user(user.id)

        return {
            "user": user,
            "profile": profile,
            "kopartner_profile": kp_profile,
            "documents": list(documents),
        }

    # ── GET /user/{user_id} ───────────────────────────────────────────────────

    async def get_public_profile(self, user_id: str) -> dict:
        user = await self.user_dao.get_by_id(user_id)
        if not user or user.is_deleted or not user.is_active:
            raise NotFoundError("User not found", error_code="USER_NOT_FOUND")

        profile = await self.profile_dao.get_by_user_id(user_id)
        kp_profile = None
        if user.role in (UserRole.kopartner, UserRole.both):
            kp_profile = await self.kp_dao.get_by_user_id(user_id)

        return {
            "user": user,
            "profile": profile,
            "kopartner_profile": kp_profile,
        }

    # ── PUT /user/me/profile ──────────────────────────────────────────────────

    async def update_profile(self, user: User, data: ProfileUpdate) -> dict:
        profile = await self.profile_dao.get_by_user_id(user.id)
        if not profile:
            raise NotFoundError("Profile not found", error_code="PROFILE_NOT_FOUND")

        updates = data.model_dump(exclude_none=True)

        # Handle services update (goes to kopartner_profiles, not profiles)
        services_update = updates.pop("services", None)
        if services_update is not None and user.role == UserRole.kopartner:
            # Validate service keys
            services_data = []
            for entry in services_update:
                svc_key = entry.get("service_key") if isinstance(entry, dict) else entry.service_key
                svc = await self.service_catalog_dao.get_by_key(svc_key)
                if not svc:
                    raise BadRequestError(f"Invalid service key: {svc_key}", error_code="INVALID_SERVICE_KEY")
                services_data.append({"service_key": svc_key})
            await self.kp_dao.update(user.id, services=services_data)

        # Handle Upi id update
        upi_update = updates.pop("upi_id", None)
        if upi_update is not None and user.role == UserRole.kopartner:
            await self.kp_dao.update(user.id, upi_id=upi_update)

        # Serialize availability list of Pydantic models to plain dicts
        if "availability" in updates:
            updates["availability"] = [
                slot.model_dump() if hasattr(slot, "model_dump") else slot
                for slot in updates["availability"]
            ]

        if updates:
            profile = await self.profile_dao.update(user.id, **updates)
        await self.profile_dao.recalculate_completed(user.id, is_kopartner=(user.role == UserRole.kopartner))
        await self.db.flush()

        # Reload after recalculate
        profile = await self.profile_dao.get_by_user_id(user.id)
        logger.info("profile_updated", user_id=user.id, fields=list(updates.keys()))
        return profile

    # ── POST /user/me/photo ───────────────────────────────────────────────────

    async def update_photo(self, user: User, file: UploadFile) -> str:
        content = await validate_photo(file)
        content_type = file.content_type or "image/jpeg"
        s3_key = make_photo_s3_key(user.id, file.filename or "photo.jpg")

        # Upload new photo first
        s3_url = upload_to_s3(content, s3_key, content_type)

        # Get current photo record before DB changes
        old_photo = await self.photo_dao.get_current(user.id)

        # Transaction: insert new history row + mark old as replaced + update profile
        profile = await self.profile_dao.get_by_user_id(user.id)
        if not profile:
            raise NotFoundError("Profile not found", error_code="PROFILE_NOT_FOUND")

        await self.photo_dao.create(
            user_id=user.id,
            profile_id=profile.id,
            s3_key=s3_key,
            s3_url=s3_url,
            is_current=True,
        )

        if old_photo:
            await self.photo_dao.mark_replaced(old_photo.id)

        await self.profile_dao.update(user.id, profile_photo=s3_url)
        await self.profile_dao.recalculate_completed(user.id, is_kopartner=(user.role == UserRole.kopartner))
        await self.db.flush()

        # Delete old S3 file after DB is committed (non-blocking on failure)
        if old_photo:
            delete_from_s3(old_photo.s3_key)

        logger.info("photo_updated", user_id=user.id, s3_key=s3_key)
        return s3_url

    # ── DELETE /user/me/photo ─────────────────────────────────────────────────

    async def delete_photo(self, user: User) -> None:
        profile = await self.profile_dao.get_by_user_id(user.id)
        if not profile:
            raise NotFoundError("Profile not found", error_code="PROFILE_NOT_FOUND")

        if not profile.profile_photo:
            raise BadRequestError(
                "No profile photo to delete",
                error_code="NO_PHOTO",
            )

        current = await self.photo_dao.get_current(user.id)

        # Clear photo from profile + mark history row deleted
        await self.profile_dao.update(user.id, profile_photo=None)
        if current:
            await self.photo_dao.mark_replaced(current.id)

        await self.profile_dao.recalculate_completed(user.id, is_kopartner=(user.role == UserRole.kopartner))
        await self.db.flush()

        # Delete from S3 (non-blocking on failure)
        if current:
            delete_from_s3(current.s3_key)

        logger.info("photo_deleted", user_id=user.id)

    # ── POST /user/me/kopartner-upgrade ───────────────────────────────────────

    async def kopartner_upgrade(self, user: User, data: KoPartnerUpgradeRequest) -> dict:
        profile = await self.profile_dao.get_by_user_id(user.id)
        if not profile:
            raise NotFoundError("Profile not found", error_code="PROFILE_NOT_FOUND")

        # Validate all service keys exist in catalog
        for entry in data.services:
            svc = await self.service_catalog_dao.get_by_key(entry.service_key)
            if not svc:
                raise BadRequestError(
                    f"Invalid service key: {entry.service_key}",
                    error_code="INVALID_SERVICE_KEY",
                )

        services_data = [
            {"service_key": e.service_key}
            for e in data.services
        ]

        existing = await self.kp_dao.get_by_user_id(user.id)

        if existing:
            # Update existing kopartner profile
            kp = await self.kp_dao.update(
                user.id,
                services=services_data,
                upi_id=data.upi_id,
            )
            logger.info("kopartner_profile_updated", user_id=user.id)
        else:
            # Create new kopartner profile + update user role
            kp = await self.kp_dao.create(
                user_id=user.id,
                services=services_data,
                upi_id=data.upi_id,
                profile_activated=True,
            )
            await self.user_dao.update(user.id, role=UserRole.kopartner)
            logger.info("kopartner_upgrade", user_id=user.id, services=len(services_data))

        await self.db.flush()
        return kp

    # ── GET /user/me/documents ────────────────────────────────────────────────

    async def get_documents(self, user: User) -> dict:
        documents = await self.doc_dao.get_by_user(user.id)
        doc_types = await self.doc_type_dao.get_active()
        return {"documents": list(documents), "document_types": list(doc_types)}

    # ── POST /user/me/documents ───────────────────────────────────────────────

    async def upload_document(
        self, user: User, doc_type_key: str, file: UploadFile, label: Optional[str] = None
    ) -> dict:
        # Validate doc type
        doc_type = await self.doc_type_dao.get_by_key(doc_type_key)
        if not doc_type:
            raise BadRequestError(
                f"Invalid document type: {doc_type_key}",
                error_code="INVALID_DOC_TYPE",
            )

        # Block if verified doc of this type already exists
        # verified = await self.doc_dao.get_verified_by_type(user.id, doc_type_key)
        # if verified:
        #     raise ConflictError(
        #         "A verified document of this type already exists",
        #         error_code="DOCUMENT_TYPE_EXISTS",
        #     )

        content = await validate_document(
            file,
            allowed_types=doc_type.allowed_file_types,
            max_size_mb=doc_type.max_size_mb,
        )
        content_type = file.content_type or "application/octet-stream"
        s3_key = make_document_s3_key(user.id, doc_type_key, file.filename or "doc")
        file_url = upload_to_s3(content, s3_key, content_type)

        doc = await self.doc_dao.create(
            user_id=user.id,
            doc_type_key=doc_type_key,
            label=label,
            s3_key=s3_key,
            file_url=file_url,
            status=DocumentStatus.verified,
            verified_at=datetime.now(timezone.utc),
            verified_by="admin"
        )
        await self.db.flush()

        logger.info("document_uploaded", user_id=user.id, doc_type=doc_type_key)
        return doc

    # ── GET /user/me/documents/{id} ───────────────────────────────────────────

    async def get_document(self, user: User, doc_id: str) -> dict:
        doc = await self.doc_dao.get_by_id(doc_id)
        if not doc or doc.user_id != user.id:
            raise NotFoundError("Document not found", error_code="DOCUMENT_NOT_FOUND")
        doc.file_url = generate_presigned_url(doc.s3_key)
        return doc

    # ── PUT /user/me/documents/{id} ───────────────────────────────────────────

    async def update_document(
        self,
        user: User,
        doc_id: str,
        data: DocumentUpdate,
        file: Optional[UploadFile] = None,
    ) -> dict:
        doc = await self.doc_dao.get_by_id(doc_id)
        if not doc or doc.user_id != user.id:
            raise NotFoundError("Document not found", error_code="DOCUMENT_NOT_FOUND")

        if doc.status == DocumentStatus.verified:
            raise ForbiddenError(
                "Cannot modify a verified document",
                error_code="DOCUMENT_VERIFIED",
            )

        updates = {}
        if data.label is not None:
            updates["label"] = data.label

        if file:
            doc_type = await self.doc_type_dao.get_by_key(doc.doc_type_key)
            content = await validate_document(
                file,
                allowed_types=doc_type.allowed_file_types if doc_type else ["application/octet-stream"],
                max_size_mb=doc_type.max_size_mb if doc_type else 5,
            )
            content_type = file.content_type or "application/octet-stream"
            new_s3_key = make_document_s3_key(user.id, doc.doc_type_key, file.filename or "doc")
            new_url = upload_to_s3(content, new_s3_key, content_type)

            old_s3_key = doc.s3_key
            updates.update(
                s3_key=new_s3_key,
                file_url=new_url,
                status=DocumentStatus.pending,
                rejection_reason=None,
            )

            doc = await self.doc_dao.update(doc_id, **updates)
            await self.db.flush()

            # Delete old S3 file (non-blocking)
            delete_from_s3(old_s3_key)
            logger.info("document_reuploaded", user_id=user.id, doc_id=doc_id)
        else:
            if updates:
                doc = await self.doc_dao.update(doc_id, **updates)
                await self.db.flush()

        return doc

    # ── DELETE /user/me/documents/{id} ────────────────────────────────────────

    async def delete_document(self, user: User, doc_id: str) -> None:
        doc = await self.doc_dao.get_by_id(doc_id)
        if not doc or doc.user_id != user.id:
            raise NotFoundError("Document not found", error_code="DOCUMENT_NOT_FOUND")

        # if doc.status == DocumentStatus.verified:
        #     raise ForbiddenError(
        #         "Cannot delete a verified document",
        #         error_code="DOCUMENT_VERIFIED",
        #     )

        s3_key = doc.s3_key
        await self.doc_dao.delete(doc_id)
        await self.db.flush()

        delete_from_s3(s3_key)
        logger.info("document_deleted", user_id=user.id, doc_id=doc_id)
