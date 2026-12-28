"""Search router."""
from typing import Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import get_current_user
from app.modules.auth.models import User
from app.modules.search.controller import SearchController

router = APIRouter(prefix="/search", tags=["search"])


def get_controller(db: AsyncSession = Depends(get_db)) -> SearchController:
    return SearchController(db)


@router.get("/kopartners")
async def search_kopartners(
    city: Optional[str] = Query(None),
    pincode: Optional[str] = Query(None),
    service: Optional[str] = Query(None),
    online: Optional[bool] = Query(None),
    name: Optional[str] = Query(None),
    gender: Optional[str] = Query(None),
    sort: str = Query("rating"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    ctrl: SearchController = Depends(get_controller),
    db: AsyncSession = Depends(get_db),
):
    # Check if user has service credits (paid for a service)
    from sqlalchemy import select, and_
    from app.modules.payment.models import Transaction, TransactionType, TransactionStatus
    from app.modules.user.models import KoPartnerProfile
    from app.core.exceptions import ForbiddenError

    if current_user.role.value == 'kopartner':
        kp = (await db.execute(
            select(KoPartnerProfile).where(KoPartnerProfile.user_id == current_user.id)
        )).scalar_one_or_none()

        if not kp or not kp.membership_paid:
            raise ForbiddenError(
                "Pay your membership first to search KoPartners",
                error_code="MEMBERSHIP_REQUIRED"
            )
        
    credits_result = await db.execute(
        select(Transaction).where(and_(
            Transaction.user_id == current_user.id,
            Transaction.type == TransactionType.booking,
            Transaction.status == TransactionStatus.success,
            Transaction.reference_id.is_(None)
        ))
    )
    user_credits = credits_result.scalars().all()
    
    if not user_credits:
        raise ForbiddenError(
            "Pay for a service first to search KoPartners",
            error_code="SERVICE_PAYMENT_REQUIRED"
        )
    
    effective_services = [service] if service else None

    return await ctrl.search_kopartners(city, pincode, effective_services, online, name, gender, sort, page, page_size)


@router.get("/kopartners/{user_id}")
async def get_kopartner_profile(
    user_id: str,
    current_user: User = Depends(get_current_user),
    ctrl: SearchController = Depends(get_controller),
):
    return await ctrl.get_kopartner_profile(user_id)
