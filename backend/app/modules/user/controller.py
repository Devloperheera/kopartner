"""
User controller — wires HTTP requests to service, shapes responses.
"""
from typing import Optional

from fastapi import UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.responses import success, created
from app.modules.auth.models import User
from app.modules.user.schemas import (
    ProfileUpdate, KoPartnerUpgradeRequest, DocumentUpdate,
    ProfileOut, KoPartnerProfileOut, DocumentOut, DocumentDetailOut,
    DocumentTypeOut, PublicProfileOut,
)
from app.modules.user.service import UserService


class UserController:
    def __init__(self, db: AsyncSession):
        self.service = UserService(db)

    async def accept_terms(self, current_user: User):
        await self.service.accept_terms(current_user)
        return success(message="Terms accepted successfully")

    async def get_me(self, current_user: User):
        data = await self.service.get_full_profile(current_user)
        return success(data={
            "user": {
                "id": current_user.id,
                "phone": current_user.phone,
                "email": current_user.email,
                "role": current_user.role.value,
                "is_active": current_user.is_active,
                "is_email_verified": current_user.is_email_verified,
                "is_phone_verified": current_user.is_phone_verified,
                "terms_accepted": current_user.terms_accepted_at is not None,
                "terms_accepted_at": current_user.terms_accepted_at.isoformat() if current_user.terms_accepted_at else None,
                "created_at": current_user.created_at.isoformat(),
                "last_login": current_user.last_login.isoformat() if current_user.last_login else None,
            },
            "profile": ProfileOut.model_validate(data["profile"]).model_dump() if data["profile"] else None,
            "kopartner_profile": KoPartnerProfileOut.model_validate(data["kopartner_profile"]).model_dump()
                if data["kopartner_profile"] else None,
            "documents": [
                DocumentOut.model_validate(d).model_dump() for d in data["documents"]
            ],
        })

    async def get_public_profile(self, user_id: str, current_user: User):
        data = await self.service.get_public_profile(user_id)
        user = data["user"]
        profile = data["profile"]
        kp = data["kopartner_profile"]

        return success(data={
            "id": user.id,
            "name": profile.name if profile else None,
            "city": profile.city if profile else None,
            "profile_photo": profile.profile_photo if profile else None,
            "bio": profile.bio if profile else None,
            "hobbies": profile.hobbies if profile else [],
            "role": user.role.value,
            "kopartner_profile": KoPartnerProfileOut.model_validate(kp).model_dump() if kp else None,
        })

    async def update_profile(self, current_user: User, data: ProfileUpdate):
        profile = await self.service.update_profile(current_user, data)
        return success(
            data=ProfileOut.model_validate(profile).model_dump(),
            message="Profile updated successfully",
        )

    async def update_photo(self, current_user: User, file: UploadFile):
        s3_url = await self.service.update_photo(current_user, file)
        return success(
            data={"profile_photo": s3_url},
            message="Profile photo updated",
        )

    async def delete_photo(self, current_user: User):
        await self.service.delete_photo(current_user)
        return success(message="Profile photo deleted")

    async def kopartner_upgrade(self, current_user: User, data: KoPartnerUpgradeRequest):
        kp = await self.service.kopartner_upgrade(current_user, data)
        return success(
            data=KoPartnerProfileOut.model_validate(kp).model_dump(),
            message="KoPartner profile saved. Pending activation.",
        )

    async def get_documents(self, current_user: User):
        data = await self.service.get_documents(current_user)
        return success(data={
            "documents": [DocumentOut.model_validate(d).model_dump() for d in data["documents"]],
            "document_types": [DocumentTypeOut.model_validate(dt).model_dump() for dt in data["document_types"]],
        })

    async def upload_document(
        self,
        current_user: User,
        doc_type_key: str,
        file: UploadFile,
        label: Optional[str] = None,
    ):
        doc = await self.service.upload_document(current_user, doc_type_key, file, label)
        return created(
            data=DocumentOut.model_validate(doc).model_dump(),
            message="Document uploaded. Pending verification.",
        )

    async def get_document(self, current_user: User, doc_id: str):
        doc = await self.service.get_document(current_user, doc_id)
        return success(data=DocumentDetailOut.model_validate(doc).model_dump())

    async def update_document(
        self,
        current_user: User,
        doc_id: str,
        label: Optional[str],
        file: Optional[UploadFile],
    ):
        data = DocumentUpdate(label=label)
        doc = await self.service.update_document(current_user, doc_id, data, file)
        return success(
            data=DocumentOut.model_validate(doc).model_dump(),
            message="Document updated",
        )

    async def delete_document(self, current_user: User, doc_id: str):
        await self.service.delete_document(current_user, doc_id)
        return success(message="Document deleted")
