import uuid
from datetime import datetime
from sqlalchemy import Boolean, DateTime, JSON, SmallInteger, String, func
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class DocumentTypeConfig(Base):
    __tablename__ = "document_type_config"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    key = mapped_column(String(50), unique=True, nullable=False, index=True)
    label = mapped_column(String(100), nullable=False)
    allowed_file_types = mapped_column(JSON, nullable=False)
    max_size_mb = mapped_column(SmallInteger, default=5, nullable=False)
    is_required = mapped_column(Boolean, default=True, nullable=False)
    is_active = mapped_column(Boolean, default=True, nullable=False)
    display_order = mapped_column(SmallInteger, default=0, nullable=False)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False)

    def __repr__(self):
        return f"<DocumentTypeConfig key={self.key} required={self.is_required}>"
