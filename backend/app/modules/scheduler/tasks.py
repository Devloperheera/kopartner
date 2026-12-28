"""
Celery tasks — all scheduled background jobs.
Each task:
  1. Logs start to scheduler_logs
  2. Executes logic
  3. Logs completion (success/failure) with duration and records processed
"""
import asyncio
import time
import traceback
from datetime import datetime, timedelta

from app.modules.scheduler.celery_app import celery_app


def _run_async(coro):
    """Helper to run async code from sync Celery task."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


async def _execute_task(task_name: str, logic_fn):
    """
    Wrapper that handles logging for any task.
    logic_fn should be an async function that returns records_processed count.
    """
    import os
    os.environ.setdefault("DEBUG", "True")

    from app.core.database import AsyncSessionLocal
    from app.modules.scheduler.dao import SchedulerLogDAO
    from app.modules.scheduler.models import TaskStatus

    started_at = datetime.utcnow()
    log_id = None

    async with AsyncSessionLocal() as db:
        dao = SchedulerLogDAO(db)

        # Log start
        log = await dao.create(
            task_name=task_name,
            status=TaskStatus.success,  # will update if failed
            started_at=started_at,
            records_processed=0,
        )
        log_id = log.id
        await db.commit()

    # Execute logic
    records = 0
    error_msg = None
    try:
        records = await logic_fn()
    except Exception as e:
        error_msg = f"{str(e)}\n{traceback.format_exc()}"

    # Log completion
    completed_at = datetime.utcnow()
    duration_ms = int((completed_at - started_at).total_seconds() * 1000)

    async with AsyncSessionLocal() as db:
        dao = SchedulerLogDAO(db)
        await dao.update(
            log_id,
            status=TaskStatus.failed if error_msg else TaskStatus.success,
            completed_at=completed_at,
            duration_ms=duration_ms,
            records_processed=records or 0,
            error=error_msg,
        )
        await db.commit()

    return {"task": task_name, "status": "failed" if error_msg else "success", "records": records}


# ── Task 1: Stale Booking Cleanup ─────────────────────────────────────────────

@celery_app.task(name="app.modules.scheduler.tasks.stale_booking_cleanup")
def stale_booking_cleanup():
    return _run_async(_execute_task("stale_booking_cleanup", _stale_booking_logic))


async def _stale_booking_logic() -> int:
    from sqlalchemy import update, select, func, and_
    from app.core.database import AsyncSessionLocal
    from app.modules.services.models import Booking, BookingStatus

    now = datetime.utcnow()

    async with AsyncSessionLocal() as db:
        # Find and cancel stale pending bookings
        result = await db.execute(
            update(Booking)
            .where(
                and_(
                    Booking.status == BookingStatus.pending,
                    Booking.expires_at < now,
                )
            )
            .values(status=BookingStatus.cancelled)
        )
        count = result.rowcount
        await db.commit()

    return count


# ── Task 2: Payment Expiry Cleanup ────────────────────────────────────────────

@celery_app.task(name="app.modules.scheduler.tasks.payment_expiry_cleanup")
def payment_expiry_cleanup():
    return _run_async(_execute_task("payment_expiry_cleanup", _payment_expiry_logic))


async def _payment_expiry_logic() -> int:
    from sqlalchemy import update, select, and_
    from app.core.database import AsyncSessionLocal
    from app.modules.payment.models import Transaction, TransactionStatus, TransactionType
    from app.modules.services.models import Booking, BookingStatus

    now = datetime.utcnow()

    async with AsyncSessionLocal() as db:
        # Find expired pending transactions
        expired_txns = await db.execute(
            select(Transaction.id, Transaction.type, Transaction.reference_id)
            .where(
                and_(
                    Transaction.status == TransactionStatus.pending,
                    Transaction.expires_at < now,
                )
            )
        )
        rows = expired_txns.all()

        if not rows:
            await db.commit()
            return 0

        txn_ids = [r.id for r in rows]
        booking_ids = [r.reference_id for r in rows if r.type == TransactionType.booking and r.reference_id]

        # Mark transactions as expired
        await db.execute(
            update(Transaction)
            .where(Transaction.id.in_(txn_ids))
            .values(status=TransactionStatus.expired, completed_at=now)
        )

        # Cancel associated bookings
        if booking_ids:
            await db.execute(
                update(Booking)
                .where(
                    and_(
                        Booking.id.in_(booking_ids),
                        Booking.status == BookingStatus.payment_pending,
                    )
                )
                .values(status=BookingStatus.cancelled)
            )

        await db.commit()
        return len(rows)


# ── Task 3: Membership Expiry Check ──────────────────────────────────────────

@celery_app.task(name="app.modules.scheduler.tasks.membership_expiry_check")
def membership_expiry_check():
    return _run_async(_execute_task("membership_expiry_check", _membership_expiry_logic))


async def _membership_expiry_logic() -> int:
    from sqlalchemy import update, select, and_
    from app.core.database import AsyncSessionLocal
    from app.modules.payment.models import Membership
    from app.modules.user.models import KoPartnerProfile

    now = datetime.utcnow()

    async with AsyncSessionLocal() as db:
        # Find expired active memberships
        expired = await db.execute(
            select(Membership.id, Membership.user_id)
            .where(
                and_(
                    Membership.is_active == True,
                    Membership.expires_at.isnot(None),
                    Membership.expires_at < now,
                )
            )
        )
        rows = expired.all()

        if not rows:
            await db.commit()
            return 0

        membership_ids = [r.id for r in rows]
        user_ids = [r.user_id for r in rows]

        # Deactivate memberships
        await db.execute(
            update(Membership)
            .where(Membership.id.in_(membership_ids))
            .values(is_active=False)
        )

        # Update KoPartner profiles
        await db.execute(
            update(KoPartnerProfile)
            .where(KoPartnerProfile.user_id.in_(user_ids))
            .values(membership_paid=False)
        )

        await db.commit()
        return len(rows)


# ── Task 4: Membership Expiry Reminder ────────────────────────────────────────

@celery_app.task(name="app.modules.scheduler.tasks.membership_expiry_reminder")
def membership_expiry_reminder():
    return _run_async(_execute_task("membership_expiry_reminder", _membership_reminder_logic))


async def _membership_reminder_logic() -> int:
    from sqlalchemy import select, and_
    from app.core.database import AsyncSessionLocal
    from app.modules.payment.models import Membership
    from app.modules.auth.models import User
    from app.modules.notification.service import NotificationService

    now = datetime.utcnow()
    seven_days = now + timedelta(days=7)
    one_day = now + timedelta(days=1)

    sent_count = 0

    async with AsyncSessionLocal() as db:
        # 7-day reminders
        seven_day_results = await db.execute(
            select(Membership.user_id, Membership.expires_at)
            .where(
                and_(
                    Membership.is_active == True,
                    Membership.expires_at.isnot(None),
                    Membership.expires_at > now + timedelta(days=6),
                    Membership.expires_at <= seven_days,
                )
            )
        )
        seven_day_users = seven_day_results.all()

        # 1-day reminders
        one_day_results = await db.execute(
            select(Membership.user_id, Membership.expires_at)
            .where(
                and_(
                    Membership.is_active == True,
                    Membership.expires_at.isnot(None),
                    Membership.expires_at > now,
                    Membership.expires_at <= one_day,
                )
            )
        )
        one_day_users = one_day_results.all()

        notif_service = NotificationService(db)

        for row in seven_day_users:
            user = await db.get(User, row.user_id)
            if user:
                await notif_service.send(
                    user_id=row.user_id,
                    type="membership_expiry",
                    title="Membership Expiring Soon",
                    body="Your KoPartner membership expires in 7 days. Renew now to keep receiving bookings.",
                    link="/membership",
                    channels=["sms", "email"],
                    recipient_phone=user.phone,
                    recipient_email=user.email,
                )
                sent_count += 1

        for row in one_day_users:
            user = await db.get(User, row.user_id)
            if user:
                await notif_service.send(
                    user_id=row.user_id,
                    type="membership_expiry",
                    title="Membership Expires Tomorrow",
                    body="Your KoPartner membership expires tomorrow! Renew now to avoid losing access.",
                    link="/membership",
                    channels=["sms", "email"],
                    recipient_phone=user.phone,
                    recipient_email=user.email,
                )
                sent_count += 1

        await db.commit()

    return sent_count
