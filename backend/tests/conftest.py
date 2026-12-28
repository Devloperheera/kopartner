"""
Shared test fixtures — in-memory SQLite, async client, mocked SMS/email.
"""
import asyncio
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from app.core.database import Base, get_db

# ── Mock SMS/Email BEFORE importing app ───────────────────────────────────────
# This prevents any real network calls during tests

import app.modules.notification.channels.sms as sms_mod
import app.modules.notification.channels.email as email_mod
import app.modules.auth.utils as auth_utils_mod

# Replace real functions with instant no-ops
sms_mod.send_sms = AsyncMock(return_value=(True, ""))
email_mod.send_email = AsyncMock(return_value=(True, ""))
email_mod.build_html_email = lambda title, body: f"<html>{body}</html>"
auth_utils_mod.send_sms_otp = AsyncMock(return_value=None)
auth_utils_mod.send_email_otp = AsyncMock(return_value=None)
auth_utils_mod.send_verification_email = AsyncMock(return_value=None)

from app.main import app  # noqa: E402 — import after mocks

# ── In-memory SQLite ──────────────────────────────────────────────────────────

TEST_DB_URL = "sqlite+aiosqlite:///:memory:"
engine_test = create_async_engine(TEST_DB_URL, echo=False)
TestSession = async_sessionmaker(bind=engine_test, class_=AsyncSession, expire_on_commit=False)


async def override_get_db():
    async with TestSession() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise


app.dependency_overrides[get_db] = override_get_db


# ── Fixtures ──────────────────────────────────────────────────────────────────

@pytest.fixture(scope="session")
def event_loop():
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(scope="session", autouse=True)
async def setup_db():
    async with engine_test.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine_test.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def db():
    async with TestSession() as session:
        yield session


@pytest_asyncio.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c


@pytest_asyncio.fixture
async def seed_services(db: AsyncSession):
    """Seed service catalog."""
    from app.modules.services.models import ServiceCatalog
    from sqlalchemy import select
    # Check if already seeded
    result = await db.execute(select(ServiceCatalog).limit(1))
    if result.scalar_one_or_none():
        return
    services = [
        ServiceCatalog(id="svc-1", key="elder_care", name="Elder Care", default_rate=1000, is_active=True, display_order=1),
        ServiceCatalog(id="svc-2", key="movie_companion", name="Movie Companion", default_rate=2000, is_active=True, display_order=2),
        ServiceCatalog(id="svc-3", key="travel_partner", name="Travel Partner", default_rate=2500, is_active=True, display_order=3),
    ]
    for s in services:
        db.add(s)
    await db.commit()


# ── Helpers ───────────────────────────────────────────────────────────────────

async def get_latest_otp(db: AsyncSession, identifier: str) -> str:
    """Read OTP directly from DB for testing verification flows."""
    from sqlalchemy import select
    from app.modules.auth.models import OTPRecord
    result = await db.execute(
        select(OTPRecord)
        .where(OTPRecord.identifier == identifier, OTPRecord.is_used == False)
        .order_by(OTPRecord.created_at.desc())
        .limit(1)
    )
    record = result.scalar_one_or_none()
    return record.otp_code if record else None
