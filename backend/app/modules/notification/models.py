import uuid
import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, JSON, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class NotificationType(str, enum.Enum):
    booking_created = "booking_created"
    booking_accepted = "booking_accepted"
    booking_rejected = "booking_rejected"
    booking_completed = "booking_completed"
    payment_success = "payment_success"
    payment_reminder = "payment_reminder"
    membership_expiry = "membership_expiry"
    payout_done = "payout_done"
    system = "system"


class NotificationChannel(str, enum.Enum):
    sms = "sms"
    email = "email"


class DeliveryStatus(str, enum.Enum):
    sent = "sent"
    failed = "failed"


class Notification(Base):
    __tablename__ = "notifications"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title = mapped_column(String(200), nullable=False)
    body = mapped_column(Text, nullable=True)
    type = mapped_column(Enum(NotificationType), nullable=False)
    is_read = mapped_column(Boolean, default=False, nullable=False, index=True)
    link = mapped_column(String(500), nullable=True)
    extra_data = mapped_column(JSON, nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False, index=True)

    logs = relationship("NotificationLog", back_populates="notification", lazy="select", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Notification user_id={self.user_id} type={self.type} read={self.is_read}>"


class NotificationLog(Base):
    __tablename__ = "notification_logs"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    notification_id = mapped_column(String(36), ForeignKey("notifications.id", ondelete="SET NULL"), nullable=True, index=True)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    channel = mapped_column(Enum(NotificationChannel), nullable=False)
    type = mapped_column(String(50), nullable=False)
    recipient = mapped_column(String(255), nullable=False)
    status = mapped_column(Enum(DeliveryStatus), nullable=False)
    error = mapped_column(Text, nullable=True)
    payload = mapped_column(JSON, nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False, index=True)

    notification = relationship("Notification", back_populates="logs")

    def __repr__(self):
        return f"<NotificationLog channel={self.channel} status={self.status}>"
