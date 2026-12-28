import uuid
import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, JSON, Numeric, SmallInteger, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class BookingStatus(str, enum.Enum):
    payment_pending = "payment_pending"
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    completed = "completed"
    cancelled = "cancelled"


class ServiceCatalog(Base):
    __tablename__ = "service_catalog"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    key = mapped_column(String(50), unique=True, nullable=False, index=True)
    name = mapped_column(String(100), nullable=False)
    default_rate = mapped_column(Integer, nullable=False)
    description = mapped_column(Text, nullable=True)
    is_active = mapped_column(Boolean, default=True, nullable=False)
    display_order = mapped_column(SmallInteger, default=0, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)

    def __repr__(self):
        return f"<ServiceCatalog key={self.key} rate={self.default_rate}>"


class Booking(Base):
    __tablename__ = "bookings"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    client_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    kopartner_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status = mapped_column(Enum(BookingStatus), default=BookingStatus.pending, nullable=False, index=True)
    selected_services = mapped_column(JSON, nullable=False)
    preferred_date = mapped_column(String(20), nullable=False)
    preferred_time = mapped_column(String(10), nullable=False)
    notes = mapped_column(Text, nullable=True)
    rejection_reason = mapped_column(Text, nullable=True)
    payout_done = mapped_column(Boolean, default=False, nullable=False, index=True)
    payout_amount = mapped_column(Numeric(10, 2), nullable=True)
    rating = mapped_column(SmallInteger, nullable=True)
    review = mapped_column(Text, nullable=True)
    reviewed_at = mapped_column(DateTime, nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False, index=True)
    accepted_at = mapped_column(DateTime, nullable=True)
    completed_at = mapped_column(DateTime, nullable=True)
    expires_at = mapped_column(DateTime, nullable=False)

    client = relationship("User", foreign_keys=[client_id], lazy="select")
    kopartner = relationship("User", foreign_keys=[kopartner_id], lazy="select")

    def __repr__(self):
        return f"<Booking id={self.id} status={self.status}>"
