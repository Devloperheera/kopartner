import uuid
import enum
from datetime import datetime
from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class UserRole(str, enum.Enum):
    client = "client"
    kopartner = "kopartner"


class OTPPurpose(str, enum.Enum):
    verify_phone = "verify_phone"
    verify_email = "verify_email"
    forgot_password = "forgot_password"


class User(Base):
    __tablename__ = "users"
    id = mapped_column(String(36), primary_key=True, default=_uuid, index=True)
    phone = mapped_column(String(15), unique=True, nullable=False, index=True)
    email = mapped_column(String(255), unique=True, nullable=True, index=True)
    hashed_password = mapped_column(String(255), nullable=False)
    role = mapped_column(Enum(UserRole), default=UserRole.client, nullable=False)
    is_active = mapped_column(Boolean, default=True, nullable=False)
    is_deleted = mapped_column(Boolean, default=False, nullable=False)
    is_email_verified = mapped_column(Boolean, default=False, nullable=False)
    is_phone_verified = mapped_column(Boolean, default=False, nullable=False)
    terms_accepted_at = mapped_column(DateTime, nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    last_login = mapped_column(DateTime, nullable=True)
    # auth relationships
    otp_records = relationship("OTPRecord", back_populates="user", lazy="select", cascade="all, delete-orphan")
    refresh_tokens = relationship("RefreshToken", back_populates="user", lazy="select", cascade="all, delete-orphan")
    email_verification_tokens = relationship("EmailVerificationToken", back_populates="user", lazy="select", cascade="all, delete-orphan")
    # user module relationships
    profile = relationship("Profile", back_populates="user", uselist=False, lazy="select", cascade="all, delete-orphan")
    kopartner_profile = relationship("KoPartnerProfile", back_populates="user", uselist=False, lazy="select", cascade="all, delete-orphan")
    documents = relationship("UserDocument", back_populates="user", lazy="select", cascade="all, delete-orphan")
    def __repr__(self): return f"<User id={self.id} phone={self.phone}>"


class OTPRecord(Base):
    __tablename__ = "otp_records"
    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    identifier = mapped_column(String(255), nullable=False, index=True)
    otp_code = mapped_column(String(6), nullable=False)
    purpose = mapped_column(Enum(OTPPurpose), nullable=False)
    attempts = mapped_column(Integer, default=0, nullable=False)
    is_used = mapped_column(Boolean, default=False, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    expires_at = mapped_column(DateTime, nullable=False)
    user = relationship("User", back_populates="otp_records")


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = mapped_column(String(255), unique=True, nullable=False)
    is_revoked = mapped_column(Boolean, default=False, nullable=False)
    user_agent = mapped_column(String(255), nullable=True)
    ip_address = mapped_column(String(45), nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    expires_at = mapped_column(DateTime, nullable=False)
    user = relationship("User", back_populates="refresh_tokens")


class EmailVerificationToken(Base):
    __tablename__ = "email_verification_tokens"
    id = mapped_column(String(36), primary_key=True, default=_uuid)
    user_id = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = mapped_column(String(255), unique=True, nullable=False)
    is_used = mapped_column(Boolean, default=False, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)
    expires_at = mapped_column(DateTime, nullable=False)
    user = relationship("User", back_populates="email_verification_tokens")
