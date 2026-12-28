import uuid
import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, JSON, Numeric, Integer, String, Text, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class DocumentStatus(str, enum.Enum):
    pending = "pending"
    verified = "verified"
    rejected = "rejected"


class Profile(Base):
    __tablename__ = "profiles"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    name = mapped_column(String(100), nullable=True)
    gender = mapped_column(String(20), nullable=True)  # male, female, other
    city = mapped_column(String(100), nullable=True)
    pincode = mapped_column(String(10), nullable=True)
    birth_year = mapped_column(Integer, nullable=True)
    profile_photo = mapped_column(String(500), nullable=True)
    bio = mapped_column(Text, nullable=True)
    hobbies = mapped_column(JSON, default=list, nullable=True)
    availability = mapped_column(JSON, nullable=True)
    profile_completed = mapped_column(Boolean, default=False, nullable=False)
    post_sanity_checked = mapped_column(Boolean, default=False, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    updated_at = mapped_column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", back_populates="profile", uselist=False)
    photo_history = relationship("ProfilePhotoHistory", back_populates="profile", lazy="select", cascade="all, delete-orphan")

    def __repr__(self):
        return f"<Profile user_id={self.user_id} completed={self.profile_completed}>"


class KoPartnerProfile(Base):
    __tablename__ = "kopartner_profiles"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False, index=True)
    services = mapped_column(JSON, default=list, nullable=False)
    upi_id = mapped_column(String(100), nullable=True)
    profile_activated = mapped_column(Boolean, default=False, nullable=False)
    membership_paid = mapped_column(Boolean, default=False, nullable=False)
    is_online = mapped_column(Boolean, default=False, nullable=False)
    last_online = mapped_column(DateTime, nullable=True)
    rating = mapped_column(Numeric(3, 2), default=0.00, nullable=False)
    total_reviews = mapped_column(Integer, default=0, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    updated_at = mapped_column(DateTime, server_default=func.now(), onupdate=func.now(), nullable=False)

    user = relationship("User", back_populates="kopartner_profile", uselist=False)

    def __repr__(self):
        return f"<KoPartnerProfile user_id={self.user_id} activated={self.profile_activated}>"


class ProfilePhotoHistory(Base):
    __tablename__ = "profile_photo_history"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    profile_id = mapped_column(String(36), ForeignKey("profiles.id", ondelete="CASCADE"), nullable=False, index=True)
    s3_key = mapped_column(String(500), nullable=False)
    s3_url = mapped_column(String(500), nullable=False)
    is_current = mapped_column(Boolean, default=False, nullable=False)
    is_deleted = mapped_column(Boolean, default=False, nullable=False)
    uploaded_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    deleted_at = mapped_column(DateTime, nullable=True)

    profile = relationship("Profile", back_populates="photo_history")

    def __repr__(self):
        return f"<ProfilePhotoHistory user_id={self.user_id} current={self.is_current}>"


class UserDocument(Base):
    __tablename__ = "user_documents"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    doc_type_key = mapped_column(String(50), nullable=False, index=True)
    label = mapped_column(String(100), nullable=True)
    s3_key = mapped_column(String(500), nullable=False)
    file_url = mapped_column(String(500), nullable=False)
    status = mapped_column(Enum(DocumentStatus), default=DocumentStatus.pending, nullable=False)
    rejection_reason = mapped_column(Text, nullable=True)
    uploaded_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    verified_at = mapped_column(DateTime, nullable=True)
    verified_by = mapped_column(String(100), nullable=True)

    user = relationship("User", back_populates="documents")

    def __repr__(self):
        return f"<UserDocument user_id={self.user_id} type={self.doc_type_key} status={self.status}>"
