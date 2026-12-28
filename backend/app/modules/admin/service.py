"""Admin service — business logic for admin operations."""
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Optional

from sqlalchemy import select, update, func, and_, or_, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import NotFoundError, BadRequestError
from app.core.logger import get_logger
from app.modules.auth.models import User, UserRole
from app.modules.user.models import Profile, KoPartnerProfile
from app.modules.services.models import Booking, BookingStatus
from app.modules.payment.models import Transaction, TransactionType, TransactionStatus, Membership, MembershipPlan

logger = get_logger(__name__)


class AdminService:
    def __init__(self, db: AsyncSession):
        self.db = db

    # ── Stats ─────────────────────────────────────────────────────────────────

    async def get_stats(self) -> dict:
        now = datetime.utcnow()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week_ago = now - timedelta(days=7)

        total_users = (await self.db.execute(
            select(func.count()).select_from(User).where(User.is_deleted == False)
        )).scalar() or 0

        total_kopartners = (await self.db.execute(
            select(func.count()).select_from(User).where(User.role == UserRole.kopartner, User.is_deleted == False)
        )).scalar() or 0

        active_kopartners = (await self.db.execute(
            select(func.count()).select_from(KoPartnerProfile).where(
                KoPartnerProfile.profile_activated == True, KoPartnerProfile.membership_paid == True
            )
        )).scalar() or 0

        total_bookings = (await self.db.execute(
            select(func.count()).select_from(Booking)
        )).scalar() or 0

        # Bookings by status
        status_rows = (await self.db.execute(
            select(Booking.status, func.count()).group_by(Booking.status)
        )).all()
        bookings_by_status = {row[0].value if hasattr(row[0], 'value') else row[0]: row[1] for row in status_rows}

        total_revenue = (await self.db.execute(
            select(func.sum(Transaction.amount)).where(Transaction.status == TransactionStatus.success)
        )).scalar() or 0

        active_memberships = (await self.db.execute(
            select(func.count()).select_from(Membership).where(Membership.is_active == True)
        )).scalar() or 0

        users_today = (await self.db.execute(
            select(func.count()).select_from(User).where(User.created_at >= today_start)
        )).scalar() or 0

        users_this_week = (await self.db.execute(
            select(func.count()).select_from(User).where(User.created_at >= week_ago)
        )).scalar() or 0

        return {
            "total_users": total_users,
            "total_kopartners": total_kopartners,
            "active_kopartners": active_kopartners,
            "total_bookings": total_bookings,
            "bookings_by_status": bookings_by_status,
            "total_revenue": float(total_revenue),
            "active_memberships": active_memberships,
            "users_registered_today": users_today,
            "users_registered_this_week": users_this_week,
        }

    # ── Users ─────────────────────────────────────────────────────────────────

    async def list_users(self, search: str = None, role: str = None,
                         is_active: bool = None, city: str = None,
                         page: int = 1, page_size: int = 50) -> dict:
        offset = (page - 1) * page_size

        query = select(User, Profile, KoPartnerProfile).join(
            Profile, Profile.user_id == User.id, isouter=True
        ).join(
            KoPartnerProfile, KoPartnerProfile.user_id == User.id, isouter=True
        ).where(User.is_deleted == False)

        count_query = select(func.count()).select_from(User).where(User.is_deleted == False)

        if search:
            search_filter = or_(
                Profile.name.ilike(f"%{search}%"),
                User.phone.ilike(f"%{search}%"),
                User.email.ilike(f"%{search}%"),
            )
            query = query.where(search_filter)
            count_query = count_query.join(Profile, Profile.user_id == User.id, isouter=True).where(search_filter)

        if role:
            query = query.where(User.role == role)
            count_query = count_query.where(User.role == role)

        if is_active is not None:
            query = query.where(User.is_active == is_active)
            count_query = count_query.where(User.is_active == is_active)

        if city:
            query = query.where(Profile.city.ilike(f"%{city}%"))

        total = (await self.db.execute(count_query)).scalar() or 0

        query = query.order_by(User.created_at.desc()).offset(offset).limit(page_size)
        rows = (await self.db.execute(query)).all()

        users = []
        for user, profile, kp in rows:
            users.append({
                "id": user.id,
                "phone": user.phone,
                "email": user.email,
                "role": user.role.value,
                "is_active": user.is_active,
                "is_deleted": user.is_deleted,
                "is_phone_verified": user.is_phone_verified,
                "is_email_verified": user.is_email_verified,
                "created_at": user.created_at.isoformat() if user.created_at else None,
                "last_login": user.last_login.isoformat() if user.last_login else None,
                "profile": {
                    "name": profile.name if profile else None,
                    "city": profile.city if profile else None,
                    "gender": profile.gender if profile else None,
                    "profile_completed": profile.profile_completed if profile else False,
                    "profile_photo": profile.profile_photo if profile else None,
                } if profile else None,
                "kopartner_profile": {
                    "membership_paid": kp.membership_paid,
                    "profile_activated": kp.profile_activated,
                    "rating": float(kp.rating or 0),
                    "total_reviews": kp.total_reviews or 0,
                } if kp else None,
            })

        return {"users": users, "total": total, "page": page, "page_size": page_size}

    async def edit_user(self, user_id: str, data: dict) -> dict:
        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user:
            raise NotFoundError("User not found")

        user_updates = {}
        profile_updates = {}

        # User table fields
        if "email" in data:
            user_updates["email"] = data["email"]
            user_updates["is_email_verified"] = False
        if "phone" in data:
            user_updates["phone"] = data["phone"]
            user_updates["is_phone_verified"] = False
        if "role" in data:
            new_role = UserRole(data["role"])
            user_updates["role"] = new_role
            # Auto-create kopartner_profile if upgrading
            if new_role == UserRole.kopartner:
                existing_kp = (await self.db.execute(
                    select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
                )).scalar_one_or_none()
                if not existing_kp:
                    self.db.add(KoPartnerProfile(
                        id=str(uuid.uuid4()), user_id=user_id,
                        services=[], profile_activated=True,
                    ))

        # Profile table fields
        for field in ("name", "city", "pincode", "gender"):
            if field in data:
                profile_updates[field] = data[field]

        if user_updates:
            await self.db.execute(update(User).where(User.id == user_id).values(**user_updates))
        if profile_updates:
            await self.db.execute(update(Profile).where(Profile.user_id == user_id).values(**profile_updates))

        await self.db.flush()
        logger.info("admin_user_edited", user_id=user_id, fields=list(data.keys()))
        return {"success": True}

    async def set_user_status(self, user_id: str, is_active: bool) -> None:
        result = await self.db.execute(select(User).where(User.id == user_id))
        if not result.scalar_one_or_none():
            raise NotFoundError("User not found")
        await self.db.execute(update(User).where(User.id == user_id).values(is_active=is_active))
        await self.db.flush()
        logger.info("admin_user_status", user_id=user_id, is_active=is_active)

    async def delete_user(self, user_id: str) -> None:
        result = await self.db.execute(select(User).where(User.id == user_id))
        if not result.scalar_one_or_none():
            raise NotFoundError("User not found")
        await self.db.execute(update(User).where(User.id == user_id).values(is_deleted=True, is_active=False))
        await self.db.flush()
        logger.info("admin_user_deleted", user_id=user_id)

    async def restore_user(self, user_id: str) -> None:
        result = await self.db.execute(select(User).where(User.id == user_id, User.is_deleted == True))
        if not result.scalar_one_or_none():
            raise NotFoundError("User not found or not deleted")
        await self.db.execute(update(User).where(User.id == user_id).values(is_deleted=False, is_active=True))
        await self.db.flush()
        logger.info("admin_user_restored", user_id=user_id)

    # ── User Full Detail ─────────────────────────────────────────────────────

    async def get_user_full(self, user_id: str) -> dict:
        """Get ALL data for a user across all tables."""
        from app.modules.notification.models import Notification, NotificationLog
        from app.modules.auth.models import OTPRecord, RefreshToken
        from app.modules.user.models import UserDocument

        user = (await self.db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user:
            raise NotFoundError("User not found")

        profile = (await self.db.execute(select(Profile).where(Profile.user_id == user_id))).scalar_one_or_none()
        kp = (await self.db.execute(select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id))).scalar_one_or_none()

        # Bookings (as client + as kopartner)
        client_bookings = (await self.db.execute(
            select(Booking).where(Booking.client_id == user_id).order_by(Booking.created_at.desc()).limit(50)
        )).scalars().all()
        kp_bookings = (await self.db.execute(
            select(Booking).where(Booking.kopartner_id == user_id).order_by(Booking.created_at.desc()).limit(50)
        )).scalars().all()

        # Transactions
        transactions = (await self.db.execute(
            select(Transaction).where(Transaction.user_id == user_id).order_by(Transaction.created_at.desc()).limit(50)
        )).scalars().all()

        # Memberships
        memberships = (await self.db.execute(
            select(Membership).where(Membership.user_id == user_id).order_by(Membership.created_at.desc())
        )).scalars().all()

        # Notifications
        notifications = (await self.db.execute(
            select(Notification).where(Notification.user_id == user_id).order_by(Notification.created_at.desc()).limit(30)
        )).scalars().all()

        # OTP records
        otps = (await self.db.execute(
            select(OTPRecord).where(OTPRecord.user_id == user_id).order_by(OTPRecord.created_at.desc()).limit(20)
        )).scalars().all()

        # Refresh tokens
        tokens = (await self.db.execute(
            select(RefreshToken).where(RefreshToken.user_id == user_id).order_by(RefreshToken.created_at.desc()).limit(20)
        )).scalars().all()

        # Documents
        documents = (await self.db.execute(
            select(UserDocument).where(UserDocument.user_id == user_id).order_by(UserDocument.uploaded_at.desc())
        )).scalars().all()

        def serialize_booking(b):
            return {
                "id": b.id, "client_id": b.client_id, "kopartner_id": b.kopartner_id,
                "status": b.status.value if hasattr(b.status, 'value') else b.status,
                "selected_services": b.selected_services, "preferred_date": b.preferred_date,
                "preferred_time": b.preferred_time, "notes": b.notes,
                "rejection_reason": b.rejection_reason, "rating": b.rating, "review": b.review,
                "payout_done": b.payout_done, "payout_amount": float(b.payout_amount) if b.payout_amount else None,
                "created_at": b.created_at.isoformat() if b.created_at else None,
                "accepted_at": b.accepted_at.isoformat() if b.accepted_at else None,
                "completed_at": b.completed_at.isoformat() if b.completed_at else None,
            }

        return {
            "user": {
                "id": user.id, "phone": user.phone, "email": user.email,
                "role": user.role.value, "is_active": user.is_active, "is_deleted": user.is_deleted,
                "is_phone_verified": user.is_phone_verified, "is_email_verified": user.is_email_verified,
                "terms_accepted_at": user.terms_accepted_at.isoformat() if user.terms_accepted_at else None,
                "created_at": user.created_at.isoformat() if user.created_at else None,
                "last_login": user.last_login.isoformat() if user.last_login else None,
            },
            "profile": {
                "id": profile.id, "name": profile.name, "gender": profile.gender,
                "city": profile.city, "pincode": profile.pincode, "birth_year": profile.birth_year,
                "bio": profile.bio, "profile_photo": profile.profile_photo,
                "hobbies": profile.hobbies, "availability": profile.availability,
                "profile_completed": profile.profile_completed,
            } if profile else None,
            "kopartner_profile": {
                "id": kp.id, "services": kp.services, "upi_id": kp.upi_id,
                "profile_activated": kp.profile_activated, "membership_paid": kp.membership_paid,
                "is_online": kp.is_online, "rating": float(kp.rating or 0),
                "total_reviews": kp.total_reviews,
            } if kp else None,
            "bookings_as_client": [serialize_booking(b) for b in client_bookings],
            "bookings_as_kopartner": [serialize_booking(b) for b in kp_bookings],
            "transactions": [{
                "id": t.id, "type": t.type.value if hasattr(t.type, 'value') else t.type,
                "amount": float(t.amount), "status": t.status.value if hasattr(t.status, 'value') else t.status,
                "provider": t.provider, "provider_order_id": t.provider_order_id,
                "reference_id": t.reference_id,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            } for t in transactions],
            "memberships": [{
                "id": m.id, "plan_key": m.plan_key, "is_active": m.is_active,
                "starts_at": m.starts_at.isoformat() if m.starts_at else None,
                "expires_at": m.expires_at.isoformat() if m.expires_at else None,
            } for m in memberships],
            "notifications": [{
                "id": n.id, "title": n.title, "type": n.type.value if hasattr(n.type, 'value') else n.type,
                "is_read": n.is_read, "created_at": n.created_at.isoformat() if n.created_at else None,
            } for n in notifications],
            "otp_records": [{
                "id": o.id, "identifier": o.identifier, "purpose": o.purpose.value if hasattr(o.purpose, 'value') else o.purpose,
                "is_used": o.is_used, "attempts": o.attempts,
                "created_at": o.created_at.isoformat() if o.created_at else None,
                "expires_at": o.expires_at.isoformat() if o.expires_at else None,
            } for o in otps],
            "refresh_tokens": [{
                "id": t.id, "is_revoked": t.is_revoked,
                "created_at": t.created_at.isoformat() if t.created_at else None,
                "expires_at": t.expires_at.isoformat() if t.expires_at else None,
            } for t in tokens],
            "documents": [{
                "id": d.id, "doc_type_key": d.doc_type_key, "label": d.label,
                "status": d.status.value if hasattr(d.status, 'value') else d.status,
                "file_url": d.file_url,
                "uploaded_at": d.uploaded_at.isoformat() if d.uploaded_at else None,
            } for d in documents],
        }

    # ── Admin Actions on User Data ────────────────────────────────────────────

    async def delete_otp_records(self, user_id: str) -> int:
        """Delete all OTP records for a user."""
        from app.modules.auth.models import OTPRecord
        result = await self.db.execute(
            select(func.count()).select_from(OTPRecord).where(OTPRecord.user_id == user_id)
        )
        count = result.scalar() or 0
        await self.db.execute(
            OTPRecord.__table__.delete().where(OTPRecord.user_id == user_id)
        )
        await self.db.flush()
        return count

    async def revoke_all_tokens(self, user_id: str) -> int:
        """Revoke all refresh tokens for a user."""
        from app.modules.auth.models import RefreshToken
        result = await self.db.execute(
            update(RefreshToken).where(
                RefreshToken.user_id == user_id, RefreshToken.is_revoked == False
            ).values(is_revoked=True)
        )
        await self.db.flush()
        return result.rowcount

    async def delete_notifications(self, user_id: str) -> int:
        """Delete all notifications for a user."""
        from app.modules.notification.models import Notification
        result = await self.db.execute(
            select(func.count()).select_from(Notification).where(Notification.user_id == user_id)
        )
        count = result.scalar() or 0
        await self.db.execute(
            Notification.__table__.delete().where(Notification.user_id == user_id)
        )
        await self.db.flush()
        return count

    async def activate_kopartner(self, user_id: str) -> None:
        kp = (await self.db.execute(
            select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
        )).scalar_one_or_none()
        if not kp:
            raise NotFoundError("KoPartner profile not found")
        await self.db.execute(
            update(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
            .values(profile_activated=True)
        )
        await self.db.flush()
        logger.info("admin_kp_activated", user_id=user_id)

    async def deactivate_kopartner(self, user_id: str) -> None:
        await self.db.execute(
            update(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
            .values(profile_activated=False)
        )
        await self.db.flush()
        logger.info("admin_kp_deactivated", user_id=user_id)

    async def bulk_activate_kopartners(self) -> int:
        """Activate all KoPartners who have membership_paid=True but profile_activated=False."""
        result = await self.db.execute(
            update(KoPartnerProfile)
            .where(KoPartnerProfile.membership_paid == True, KoPartnerProfile.profile_activated == False)
            .values(profile_activated=True)
        )
        await self.db.flush()
        count = result.rowcount
        logger.info("admin_bulk_activate", count=count)
        return count

    async def manage_membership(self, user_id: str, plan_key: str, action: str) -> None:
        kp = (await self.db.execute(
            select(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
        )).scalar_one_or_none()
        if not kp:
            raise NotFoundError("KoPartner profile not found")

        if action == "activate":
            # Get plan duration
            plan = (await self.db.execute(
                select(MembershipPlan).where(MembershipPlan.key == plan_key)
            )).scalar_one_or_none()
            if not plan:
                raise BadRequestError(f"Invalid plan: {plan_key}")

            now = datetime.utcnow()
            expires_at = now + timedelta(days=plan.duration_days) if plan.duration_days else None

            # Create transaction
            txn_id = str(uuid.uuid4())
            self.db.add(Transaction(
                id=txn_id, user_id=user_id, type=TransactionType.membership,
                amount=Decimal(str(plan.base_amount)), status=TransactionStatus.success,
                provider="admin", provider_order_id=f"admin_{txn_id[:8]}",
                reference_id=plan_key, created_at=now, completed_at=now, expires_at=now,
            ))
            await self.db.flush()  # Transaction must exist before membership FK

            # Upsert membership
            existing = (await self.db.execute(
                select(Membership).where(Membership.user_id == user_id)
            )).scalar_one_or_none()
            if existing:
                await self.db.execute(
                    update(Membership).where(Membership.user_id == user_id)
                    .values(plan_key=plan_key, transaction_id=txn_id, starts_at=now,
                            expires_at=expires_at, is_active=True)
                )
            else:
                self.db.add(Membership(
                    id=str(uuid.uuid4()), user_id=user_id, plan_key=plan_key,
                    transaction_id=txn_id, starts_at=now, expires_at=expires_at, is_active=True,
                ))

            await self.db.execute(
                update(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
                .values(membership_paid=True)
            )

        elif action == "revoke":
            await self.db.execute(
                update(Membership).where(Membership.user_id == user_id).values(is_active=False)
            )
            await self.db.execute(
                update(KoPartnerProfile).where(KoPartnerProfile.user_id == user_id)
                .values(membership_paid=False)
            )

        await self.db.flush()
        logger.info("admin_membership_action", user_id=user_id, action=action, plan=plan_key)

    # ── Bookings ──────────────────────────────────────────────────────────────

    async def list_bookings(self, status: str = None, client_id: str = None,
                            kopartner_id: str = None, payout_done: bool = None,
                            page: int = 1, page_size: int = 50) -> dict:
        offset = (page - 1) * page_size

        query = select(Booking)
        count_query = select(func.count()).select_from(Booking)

        if status:
            statuses = [s.strip() for s in status.split(",")]
            query = query.where(Booking.status.in_(statuses))
            count_query = count_query.where(Booking.status.in_(statuses))
        if client_id:
            query = query.where(Booking.client_id == client_id)
            count_query = count_query.where(Booking.client_id == client_id)
        if kopartner_id:
            query = query.where(Booking.kopartner_id == kopartner_id)
            count_query = count_query.where(Booking.kopartner_id == kopartner_id)
        if payout_done is not None:
            query = query.where(Booking.payout_done == payout_done)
            count_query = count_query.where(Booking.payout_done == payout_done)

        total = (await self.db.execute(count_query)).scalar() or 0
        query = query.order_by(Booking.created_at.desc()).offset(offset).limit(page_size)
        bookings_raw = (await self.db.execute(query)).scalars().all()

        bookings = []
        for b in bookings_raw:
            # Get names
            client_profile = (await self.db.execute(
                select(Profile).where(Profile.user_id == b.client_id)
            )).scalar_one_or_none()
            kp_profile = (await self.db.execute(
                select(Profile).where(Profile.user_id == b.kopartner_id)
            )).scalar_one_or_none()
            client_user = (await self.db.execute(
                select(User).where(User.id == b.client_id)
            )).scalar_one_or_none()
            kp_user = (await self.db.execute(
                select(User).where(User.id == b.kopartner_id)
            )).scalar_one_or_none()

            bookings.append({
                "id": b.id,
                "client_id": b.client_id,
                "client_name": client_profile.name if client_profile else None,
                "client_phone": client_user.phone if client_user else None,
                "kopartner_id": b.kopartner_id,
                "kopartner_name": kp_profile.name if kp_profile else None,
                "kopartner_phone": kp_user.phone if kp_user else None,
                "status": b.status.value if hasattr(b.status, 'value') else b.status,
                "selected_services": b.selected_services,
                "preferred_date": b.preferred_date,
                "preferred_time": b.preferred_time,
                "payout_done": b.payout_done,
                "payout_amount": float(b.payout_amount) if b.payout_amount else None,
                "rating": b.rating,
                "review": b.review,
                "created_at": b.created_at.isoformat() if b.created_at else None,
            })

        return {"bookings": bookings, "total": total, "page": page, "page_size": page_size}

    async def mark_payout(self, booking_id: str, amount: float = None) -> None:
        booking = (await self.db.execute(
            select(Booking).where(Booking.id == booking_id)
        )).scalar_one_or_none()
        if not booking:
            raise NotFoundError("Booking not found")

        updates = {"payout_done": True}
        if amount is not None:
            updates["payout_amount"] = Decimal(str(amount))

        await self.db.execute(update(Booking).where(Booking.id == booking_id).values(**updates))
        await self.db.flush()
        logger.info("admin_payout_marked", booking_id=booking_id)

    # ── Transactions ──────────────────────────────────────────────────────────

    async def list_transactions(self, type: str = None, status: str = None,
                                provider: str = None, user_id: str = None,
                                page: int = 1, page_size: int = 50) -> dict:
        offset = (page - 1) * page_size

        query = select(Transaction)
        count_query = select(func.count()).select_from(Transaction)

        if type:
            query = query.where(Transaction.type == type)
            count_query = count_query.where(Transaction.type == type)
        if status:
            query = query.where(Transaction.status == status)
            count_query = count_query.where(Transaction.status == status)
        if provider:
            query = query.where(Transaction.provider == provider)
            count_query = count_query.where(Transaction.provider == provider)
        if user_id:
            query = query.where(Transaction.user_id == user_id)
            count_query = count_query.where(Transaction.user_id == user_id)

        total = (await self.db.execute(count_query)).scalar() or 0
        query = query.order_by(Transaction.created_at.desc()).offset(offset).limit(page_size)
        txns_raw = (await self.db.execute(query)).scalars().all()

        transactions = []
        for t in txns_raw:
            # Get user info
            profile = (await self.db.execute(
                select(Profile).where(Profile.user_id == t.user_id)
            )).scalar_one_or_none()
            user = (await self.db.execute(
                select(User).where(User.id == t.user_id)
            )).scalar_one_or_none()

            transactions.append({
                "id": t.id,
                "user_id": t.user_id,
                "user_phone": user.phone if user else None,
                "user_name": profile.name if profile else None,
                "type": t.type.value if hasattr(t.type, 'value') else t.type,
                "amount": float(t.amount),
                "status": t.status.value if hasattr(t.status, 'value') else t.status,
                "provider": t.provider,
                "provider_order_id": t.provider_order_id,
                "reference_id": t.reference_id,
                "created_at": t.created_at.isoformat() if t.created_at else None,
                "completed_at": t.completed_at.isoformat() if t.completed_at else None,
            })

        return {"transactions": transactions, "total": total, "page": page, "page_size": page_size}
