import uuid
import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, JSON, Numeric, SmallInteger, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class TransactionType(str, enum.Enum):
    membership = "membership"
    booking = "booking"


class TransactionStatus(str, enum.Enum):
    pending = "pending"
    success = "success"
    failed = "failed"
    expired = "expired"


class MembershipPlan(Base):
    __tablename__ = "membership_plans"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    key = mapped_column(String(50), unique=True, nullable=False, index=True)
    name = mapped_column(String(100), nullable=False)
    base_amount = mapped_column(Integer, nullable=False)
    original_amount = mapped_column(Integer, nullable=False)
    duration_days = mapped_column(Integer, nullable=True)
    description = mapped_column(Text, nullable=True)
    is_active = mapped_column(Boolean, default=True, nullable=False)
    display_order = mapped_column(SmallInteger, default=0, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)

    def __repr__(self):
        return f"<MembershipPlan key={self.key} amount={self.base_amount}>"


class Membership(Base):
    __tablename__ = "memberships"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    plan_key = mapped_column(String(50), nullable=False)
    transaction_id = mapped_column(String(36), ForeignKey("transactions.id"), nullable=False)
    starts_at = mapped_column(DateTime, nullable=False)
    expires_at = mapped_column(DateTime, nullable=True)
    is_active = mapped_column(Boolean, default=True, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    updated_at = mapped_column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    def __repr__(self):
        return f"<Membership user_id={self.user_id} plan={self.plan_key} active={self.is_active}>"


class Transaction(Base):
    __tablename__ = "transactions"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    type = mapped_column(Enum(TransactionType), nullable=False)
    amount = mapped_column(Numeric(10, 2), nullable=False)
    status = mapped_column(Enum(TransactionStatus), default=TransactionStatus.pending, nullable=False, index=True)
    provider = mapped_column(String(50), default="cashfree", nullable=False)
    provider_order_id = mapped_column(String(100), unique=True, nullable=True, index=True)
    provider_payment_id = mapped_column(String(100), nullable=True)
    provider_data = mapped_column(JSON, nullable=True)
    reference_id = mapped_column(String(100), nullable=True, index=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False, index=True)
    completed_at = mapped_column(DateTime, nullable=True)
    expires_at = mapped_column(DateTime, nullable=False)

    def __repr__(self):
        return f"<Transaction id={self.id} type={self.type} status={self.status}>"
