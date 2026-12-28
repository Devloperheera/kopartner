"""Payment DAO — DB queries."""
from typing import Optional, Sequence

from sqlalchemy import select, update, func, and_
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.payment.models import (
    MembershipPlan, Membership, Transaction, TransactionStatus, TransactionType,
)


class MembershipPlanDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_active(self) -> Sequence[MembershipPlan]:
        result = await self.db.execute(
            select(MembershipPlan)
            .where(MembershipPlan.is_active == True)
            .order_by(MembershipPlan.display_order)
        )
        return result.scalars().all()

    async def get_by_key(self, key: str) -> Optional[MembershipPlan]:
        result = await self.db.execute(
            select(MembershipPlan).where(
                and_(MembershipPlan.key == key, MembershipPlan.is_active == True)
            )
        )
        return result.scalar_one_or_none()


class MembershipDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def get_by_user(self, user_id: str) -> Optional[Membership]:
        result = await self.db.execute(
            select(Membership).where(Membership.user_id == user_id)
        )
        return result.scalar_one_or_none()

    async def get_active_for_user(self, user_id: str) -> Optional[Membership]:
        from datetime import datetime
        now = datetime.utcnow()
        result = await self.db.execute(
            select(Membership).where(
                and_(
                    Membership.user_id == user_id,
                    Membership.is_active == True,
                    # Either no expiry (lifetime) or not expired
                    (Membership.expires_at == None) | (Membership.expires_at > now),
                )
            )
        )
        return result.scalar_one_or_none()

    async def create(self, **kwargs) -> Membership:
        m = Membership(**kwargs)
        self.db.add(m)
        await self.db.flush()
        await self.db.refresh(m)
        return m

    async def upsert(self, user_id: str, **kwargs) -> Membership:
        existing = await self.get_by_user(user_id)
        if existing:
            for k, v in kwargs.items():
                setattr(existing, k, v)
            await self.db.flush()
            await self.db.refresh(existing)
            return existing
        return await self.create(user_id=user_id, **kwargs)


class TransactionDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> Transaction:
        txn = Transaction(**kwargs)
        self.db.add(txn)
        await self.db.flush()
        await self.db.refresh(txn)
        return txn

    async def get_by_id(self, txn_id: str) -> Optional[Transaction]:
        result = await self.db.execute(
            select(Transaction).where(Transaction.id == txn_id)
        )
        return result.scalar_one_or_none()

    async def get_by_order_id(self, provider_order_id: str) -> Optional[Transaction]:
        result = await self.db.execute(
            select(Transaction).where(Transaction.provider_order_id == provider_order_id)
        )
        return result.scalar_one_or_none()

    async def update(self, txn_id: str, **kwargs) -> Optional[Transaction]:
        await self.db.execute(
            update(Transaction).where(Transaction.id == txn_id).values(**kwargs)
        )
        return await self.get_by_id(txn_id)

    async def list_for_user(
        self,
        user_id: str,
        type_filter: Optional[str] = None,
        status_filter: Optional[str] = None,
        offset: int = 0,
        limit: int = 20,
    ) -> Sequence[Transaction]:
        q = select(Transaction).where(Transaction.user_id == user_id)
        if type_filter:
            q = q.where(Transaction.type == type_filter)
        if status_filter:
            q = q.where(Transaction.status == status_filter)
        q = q.order_by(Transaction.created_at.desc()).offset(offset).limit(limit)
        result = await self.db.execute(q)
        return result.scalars().all()

    async def count_for_user(
        self, user_id: str, type_filter: Optional[str] = None, status_filter: Optional[str] = None
    ) -> int:
        q = select(func.count()).select_from(Transaction).where(Transaction.user_id == user_id)
        if type_filter:
            q = q.where(Transaction.type == type_filter)
        if status_filter:
            q = q.where(Transaction.status == status_filter)
        result = await self.db.execute(q)
        return result.scalar_one()
