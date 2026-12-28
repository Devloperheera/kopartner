import uuid
import enum
from datetime import datetime
from sqlalchemy import DateTime, Enum, Integer, JSON, String, Text, func
from sqlalchemy.orm import mapped_column
from app.core.database import Base


def _uuid():
    return str(uuid.uuid4())


class TaskStatus(str, enum.Enum):
    success = "success"
    failed = "failed"


class SchedulerLog(Base):
    __tablename__ = "scheduler_logs"

    id = mapped_column(String(36), primary_key=True, default=_uuid)
    task_name = mapped_column(String(100), nullable=False, index=True)
    status = mapped_column(Enum(TaskStatus), nullable=False)
    started_at = mapped_column(DateTime, nullable=False)
    completed_at = mapped_column(DateTime, nullable=True)
    duration_ms = mapped_column(Integer, nullable=True)
    records_processed = mapped_column(Integer, default=0, nullable=False)
    error = mapped_column(Text, nullable=True)
    metadata_json = mapped_column(JSON, nullable=True)
    created_at = mapped_column(DateTime, server_default=func.now(), nullable=False, index=True)

    def __repr__(self):
        return f"<SchedulerLog task={self.task_name} status={self.status}>"
