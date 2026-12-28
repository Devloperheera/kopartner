"""
Auth DAO — all raw DB queries for auth module.
No business logic. Only data access.
"""
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select, update, and_, or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import OTPRecord, OTPPurpose, RefreshToken, EmailVerificationToken, User


class UserDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_id(self, user_id: str) -> Optional[User]:
        result = await self.db.execute(select(User).where(User.id == user_id))
        return result.scalar_one_or_none()

    async def get_by_phone(self, phone: str) -> Optional[User]:
        result = await self.db.execute(select(User).where(User.phone == phone))
        return result.scalar_one_or_none()

    async def get_by_email(self, email: str) -> Optional[User]:
        result = await self.db.execute(
            select(User).where(User.email == email)
        )
        return result.scalar_one_or_none()

    async def get_by_phone_or_email(self, identifier: str) -> Optional[User]:
        if "@" in identifier:
            result = await self.db.execute(
                select(User).where(User.email == identifier)
            )
            return result.scalar_one_or_none()

        # Normalize to clean 10 digit number
        digits = "".join(filter(str.isdigit, identifier))

        if digits.startswith("91") and len(digits) > 10:
            digits = digits[2:]

        clean = digits[-10:]

        result = await self.db.execute(
            select(User).where(
                User.phone.like(f"%{clean}")
            )
        )

        return result.scalars().first()

    async def create(self, **kwargs) -> User:
        user = User(**kwargs)
        self.db.add(user)
        await self.db.flush()
        await self.db.refresh(user)
        return user

    async def update(self, user_id: str, **kwargs) -> None:
        await self.db.execute(
            update(User).where(User.id == user_id).values(**kwargs)
        )

    async def set_last_login(self, user_id: str) -> None:
        await self.db.execute(
            update(User)
            .where(User.id == user_id)
            .values(last_login=datetime.now(timezone.utc))
        )


class OTPRecordDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> OTPRecord:
        record = OTPRecord(**kwargs)
        self.db.add(record)
        await self.db.flush()
        await self.db.refresh(record)
        return record

    async def get_latest_valid(
        self, identifier: str, purpose: OTPPurpose
    ) -> Optional[OTPRecord]:
        """Get the latest unused, unexpired OTP for an identifier+purpose."""
        from datetime import datetime
        now = datetime.utcnow()  # naive UTC — matches SQLite storage
        result = await self.db.execute(
            select(OTPRecord)
            .where(
                and_(
                    OTPRecord.identifier == identifier,
                    OTPRecord.purpose == purpose,
                    OTPRecord.is_used == False,
                    OTPRecord.expires_at > now,
                )
            )
            .order_by(OTPRecord.created_at.desc())
            .limit(1)
        )
        return result.scalar_one_or_none()

    async def invalidate_all(self, identifier: str, purpose: OTPPurpose) -> None:
        """Mark all existing OTPs for this identifier+purpose as used."""
        await self.db.execute(
            update(OTPRecord)
            .where(
                and_(
                    OTPRecord.identifier == identifier,
                    OTPRecord.purpose == purpose,
                    OTPRecord.is_used == False,
                )
            )
            .values(is_used=True)
        )

    async def increment_attempts(self, otp_id: str) -> int:
        """Increment attempt counter and return new count."""
        result = await self.db.execute(
            select(OTPRecord).where(OTPRecord.id == otp_id)
        )
        record = result.scalar_one_or_none()
        if record:
            record.attempts += 1
            await self.db.flush()
            return record.attempts
        return 0

    async def mark_used(self, otp_id: str) -> None:
        await self.db.execute(
            update(OTPRecord).where(OTPRecord.id == otp_id).values(is_used=True)
        )


class RefreshTokenDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> RefreshToken:
        token = RefreshToken(**kwargs)
        self.db.add(token)
        await self.db.flush()
        await self.db.refresh(token)
        return token

    async def get_by_hash(self, token_hash: str) -> Optional[RefreshToken]:
        result = await self.db.execute(
            select(RefreshToken).where(RefreshToken.token_hash == token_hash)
        )
        return result.scalar_one_or_none()

    async def revoke(self, token_id: str) -> None:
        await self.db.execute(
            update(RefreshToken).where(RefreshToken.id == token_id).values(is_revoked=True)
        )

    async def revoke_all_for_user(self, user_id: str) -> None:
        await self.db.execute(
            update(RefreshToken)
            .where(and_(RefreshToken.user_id == user_id, RefreshToken.is_revoked == False))
            .values(is_revoked=True)
        )


class EmailVerificationTokenDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> EmailVerificationToken:
        token = EmailVerificationToken(**kwargs)
        self.db.add(token)
        await self.db.flush()
        await self.db.refresh(token)
        return token

    async def get_by_hash(self, token_hash: str) -> Optional[EmailVerificationToken]:
        result = await self.db.execute(
            select(EmailVerificationToken).where(
                EmailVerificationToken.token_hash == token_hash
            )
        )
        return result.scalar_one_or_none()

    async def mark_used(self, token_id: str) -> None:
        await self.db.execute(
            update(EmailVerificationToken)
            .where(EmailVerificationToken.id == token_id)
            .values(is_used=True)
        )

    async def invalidate_all_for_user(self, user_id: str) -> None:
        await self.db.execute(
            update(EmailVerificationToken)
            .where(
                and_(
                    EmailVerificationToken.user_id == user_id,
                    EmailVerificationToken.is_used == False,
                )
            )
            .values(is_used=True)
        )
