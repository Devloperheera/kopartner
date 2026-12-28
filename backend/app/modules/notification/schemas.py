"""Notification schemas."""
from datetime import datetime
from typing import Any, List, Optional
from pydantic import BaseModel


class NotificationOut(BaseModel):
    id: str
    title: str
    body: Optional[str]
    type: str
    is_read: bool
    link: Optional[str]
    extra_data: Optional[Any]
    created_at: datetime

    model_config = {"from_attributes": True}
