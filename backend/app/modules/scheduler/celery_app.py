"""
Celery application configuration for KoPartner scheduled tasks.
"""
import os
from celery import Celery
from celery.schedules import crontab

# Load env vars
REDIS_URL = os.environ.get("REDIS_URL", "redis://localhost:6379/0")

celery_app = Celery(
    "kopartner",
    broker=REDIS_URL,
    backend=REDIS_URL,
    include=["app.modules.scheduler.tasks"],
)

celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Kolkata",
    enable_utc=True,
    task_track_started=True,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
)

# Beat schedule — all tasks run daily
celery_app.conf.beat_schedule = {
    "stale-booking-cleanup": {
        "task": "app.modules.scheduler.tasks.stale_booking_cleanup",
        "schedule": crontab(hour=2, minute=0),  # Daily at 2:00 AM IST
    },
    "payment-expiry-cleanup": {
        "task": "app.modules.scheduler.tasks.payment_expiry_cleanup",
        "schedule": crontab(hour=2, minute=30),  # Daily at 2:30 AM IST
    },
    "membership-expiry-check": {
        "task": "app.modules.scheduler.tasks.membership_expiry_check",
        "schedule": crontab(hour=3, minute=0),  # Daily at 3:00 AM IST
    },
    "membership-expiry-reminder": {
        "task": "app.modules.scheduler.tasks.membership_expiry_reminder",
        "schedule": crontab(hour=9, minute=0),  # Daily at 9:00 AM IST
    },
}
