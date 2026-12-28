"""
User DAO — all raw DB queries for the user module.
"""
from datetime import datetime, timezone
from typing import Optional, Sequence, List, Set

from sqlalchemy import select, update, and_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm import joinedload

from app.modules.user.models import (
    Profile, KoPartnerProfile, ProfilePhotoHistory, UserDocument, DocumentStatus
)
from app.modules.services.models import ServiceCatalog
from app.modules.config.models import DocumentTypeConfig


class ProfileDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_user_id(self, user_id: str) -> Optional[Profile]:
        result = await self.db.execute(
            select(Profile)
            .options(joinedload(Profile.user))
            .where(Profile.user_id == user_id)
        )
        return result.scalar_one_or_none()
    
    # async def get_profiles_with_contact_by_user_id(self, user_id: str) -> Optional[Profile]:
    #     result = await self.db.execute(
    #         select(Profile).where(Profile.user_id == user_id)
    #     )
            
    #     # We join User to get phone and email, and use selectinload or joinedload 
    #     # depending on how your Base models are configured.
    #     stmt = (
    #         select(Profile)
    #         .where(Profile.user_id.in_(user_ids))
    #     )
        
    #     result = await db_session.execute(stmt)
    #     profiles = result.scalars().all()
        
    #     # Map by user_id for instant O(1) lookups in memory
    #     return {profile.user_id: profile for profile in profiles}

    async def create(self, **kwargs) -> Profile:
        profile = Profile(**kwargs)
        self.db.add(profile)
        await self.db.flush()
        await self.db.refresh(profile)
        return profile

    async def update(self, user_id: str, **kwargs) -> Optional[Profile]:
        await self.db.execute(
            update(Profile).where(Profile.user_id == user_id).values(**kwargs)
        )
        return await self.get_by_user_id(user_id)

    def _is_completed(self, profile: Profile, is_kopartner: bool = False) -> bool:
        """Check if all required fields are filled."""
        base_complete = all([
            profile.name,
            profile.city,
            profile.pincode,
            profile.birth_year,
            profile.bio,
            profile.profile_photo,
        ])
        if not base_complete:
            return False
        # KoPartners also need at least one day enabled in availability
        if is_kopartner:
            avail = profile.availability
            if not avail or not isinstance(avail, list):
                return False
            has_enabled_day = any(
                slot.get("enabled", False) for slot in avail if isinstance(slot, dict)
            )
            if not has_enabled_day:
                return False
        return True

    async def recalculate_completed(self, user_id: str, is_kopartner: bool = False) -> bool:
        profile = await self.get_by_user_id(user_id)
        if not profile:
            return False
        completed = self._is_completed(profile, is_kopartner)

        # For KoPartners, also check if services are selected
        if is_kopartner and completed:
            from app.modules.user.models import KoPartnerProfile
            from sqlalchemy import select
            result = await self.db.execute(
                select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
            )
            kp = result.scalar_one_or_none()
            if not kp or not kp.services or len(kp.services) == 0:
                completed = False

        await self.db.execute(
            update(Profile)
            .where(Profile.user_id == user_id)
            .values(profile_completed=completed)
        )
        return completed


class KoPartnerProfileDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_user_id(self, user_id: str) -> Optional[KoPartnerProfile]:
        result = await self.db.execute(
            select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
        )
        return result.scalar_one_or_none()

    async def create(self, **kwargs) -> KoPartnerProfile:
        kp = KoPartnerProfile(**kwargs)
        self.db.add(kp)
        await self.db.flush()
        await self.db.refresh(kp)
        return kp

    async def update(self, user_id: str, **kwargs) -> Optional[KoPartnerProfile]:
        await self.db.execute(
            update(KoPartnerProfile)
            .where(KoPartnerProfile.user_id == user_id)
            .values(**kwargs)
        )
        return await self.get_by_user_id(user_id)


class PhotoHistoryDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_current(self, user_id: str) -> Optional[ProfilePhotoHistory]:
        result = await self.db.execute(
            select(ProfilePhotoHistory).where(
                and_(
                    ProfilePhotoHistory.user_id == user_id,
                    ProfilePhotoHistory.is_current == True,
                )
            )
        )
        return result.scalar_one_or_none()

    async def create(self, **kwargs) -> ProfilePhotoHistory:
        record = ProfilePhotoHistory(**kwargs)
        self.db.add(record)
        await self.db.flush()
        await self.db.refresh(record)
        return record

    async def mark_replaced(self, photo_id: str) -> None:
        await self.db.execute(
            update(ProfilePhotoHistory)
            .where(ProfilePhotoHistory.id == photo_id)
            .values(
                is_current=False,
                is_deleted=True,
                deleted_at=datetime.now(timezone.utc),
            )
        )


class DocumentDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, doc_id: str) -> Optional[UserDocument]:
        result = await self.db.execute(
            select(UserDocument).where(UserDocument.id == doc_id)
        )
        return result.scalar_one_or_none()

    async def get_by_user(self, user_id: str) -> Sequence[UserDocument]:
        result = await self.db.execute(
            select(UserDocument)
            .where(UserDocument.user_id == user_id)
            .order_by(UserDocument.uploaded_at.desc())
        )
        return result.scalars().all()

    async def get_verified_by_type(self, user_id: str, doc_type_key: str) -> Optional[UserDocument]:
        result = await self.db.execute(
            select(UserDocument).where(
                and_(
                    UserDocument.user_id == user_id,
                    UserDocument.doc_type_key == doc_type_key,
                    UserDocument.status == DocumentStatus.verified,
                )
            )
        )
        return result.scalar_one_or_none()

    async def create(self, **kwargs) -> UserDocument:
        doc = UserDocument(**kwargs)
        self.db.add(doc)
        await self.db.flush()
        await self.db.refresh(doc)
        return doc

    async def update(self, doc_id: str, **kwargs) -> Optional[UserDocument]:
        await self.db.execute(
            update(UserDocument).where(UserDocument.id == doc_id).values(**kwargs)
        )
        return await self.get_by_id(doc_id)

    async def delete(self, doc_id: str) -> None:
        doc = await self.get_by_id(doc_id)
        if doc:
            await self.db.delete(doc)
            await self.db.flush()


class ServiceCatalogDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active(self) -> Sequence[ServiceCatalog]:
        result = await self.db.execute(
            select(ServiceCatalog)
            .where(ServiceCatalog.is_active == True)
            .order_by(ServiceCatalog.display_order)
        )
        return result.scalars().all()

    async def get_by_key(self, key: str) -> Optional[ServiceCatalog]:
        result = await self.db.execute(
            select(ServiceCatalog).where(
                and_(ServiceCatalog.key == key, ServiceCatalog.is_active == True)
            )
        )
        return result.scalar_one_or_none()


class DocumentTypeConfigDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active(self) -> Sequence[DocumentTypeConfig]:
        result = await self.db.execute(
            select(DocumentTypeConfig)
            .where(DocumentTypeConfig.is_active == True)
            .order_by(DocumentTypeConfig.display_order)
        )
        return result.scalars().all()

    async def get_by_key(self, key: str) -> Optional[DocumentTypeConfig]:
        result = await self.db.execute(
            select(DocumentTypeConfig).where(
                and_(DocumentTypeConfig.key == key, DocumentTypeConfig.is_active == True)
            )
        )
        return result.scalar_one_or_none()
