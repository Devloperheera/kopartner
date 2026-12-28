"""
Lazy check utilities — called inline during API requests.
These ensure users always see correct state without waiting for background sweeps.
"""
from datetime import datetime

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import update

from app.core.logger import get_logger

logger = get_logger(__name__)


async def check_booking_expiry(db: AsyncSession, booking) -> None:
    """If a pending booking has expired, mark it cancelled inline."""
    from app.modules.services.models import Booking, BookingStatus

    if booking.status == BookingStatus.pending and booking.expires_at:
        if booking.expires_at < datetime.utcnow():
            await db.execute(
                update(Booking)
                .where(Booking.id == booking.id)
                .values(status=BookingStatus.cancelled)
            )
            booking.status = BookingStatus.cancelled
            logger.debug("lazy_booking_cancelled", booking_id=booking.id)


async def check_transaction_expiry(db: AsyncSession, txn) -> bool:
    """If a pending transaction has expired, mark it expired. Returns True if expired."""
    from app.modules.payment.models import Transaction, TransactionStatus

    if txn.status == TransactionStatus.pending and txn.expires_at:
        if txn.expires_at < datetime.utcnow():
            await db.execute(
                update(Transaction)
                .where(Transaction.id == txn.id)
                .values(status=TransactionStatus.expired, completed_at=datetime.utcnow())
            )
            txn.status = TransactionStatus.expired
            logger.debug("lazy_transaction_expired", txn_id=txn.id)
            return True
    return False
