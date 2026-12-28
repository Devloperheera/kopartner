"""Scheduler DAO — logs task executions."""
from datetime import datetime
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.scheduler.models import SchedulerLog, TaskStatus


class SchedulerLogDAO:
    def __init__(self, db: AsyncSession):
        self.db = db

    async def create(self, **kwargs) -> SchedulerLog:
        log = SchedulerLog(**kwargs)
        self.db.add(log)
        await self.db.flush()
        await self.db.refresh(log)
        return log

    async def update(self, log_id: str, **kwargs) -> None:
        log = await self.db.get(SchedulerLog, log_id)
        if log:
            for k, v in kwargs.items():
                setattr(log, k, v)
            await self.db.flush()
