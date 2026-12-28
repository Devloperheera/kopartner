"""
Full end-to-end flow tests.
Tests the complete user journey from registration to booking completion.

Flow 1: Client Journey
  Register → Accept Terms → Complete Profile → Verify Phone → Search → Book

Flow 2: KoPartner Journey
  Register → Complete Profile → Upgrade → Pay Membership → Receive Booking → Accept → Complete

Flow 3: Booking Lifecycle
  Client pays → Booking created (pending) → KoPartner accepts → Client completes with review
"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update

from tests.conftest import get_latest_otp

PWD = "Test@1234"


def h(token):
    return {"Authorization": f"Bearer {token}"}


# ══════════════════════════════════════════════════════════════════════════════
# FLOW 1: COMPLETE CLIENT JOURNEY
# ══════════════════════════════════════════════════════════════════════════════

class TestClientJourney:
    """Full client flow: register → terms → profile → verify phone → search."""

    async def test_full_client_flow(self, client: AsyncClient, db: AsyncSession):
        # ── Step 1: Register ──────────────────────────────────────────────
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000001",
            "email": "client_flow@test.com",
            "password": PWD,
        })
        assert res.status_code == 201
        data = res.json()["data"]
        token = data["access_token"]
        user_id = data["user"]["id"]
        assert data["user"]["role"] == "client"
        assert data["user"]["terms_accepted"] is False

        # ── Step 2: Accept Terms ──────────────────────────────────────────
        res = await client.post("/api/v1/user/me/accept-terms", headers=h(token))
        assert res.status_code == 200

        # Verify terms accepted
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["user"]["terms_accepted"] is True

        # ── Step 3: Update Profile ────────────────────────────────────────
        res = await client.put("/api/v1/user/me/profile", json={
            "name": "Test Client",
            "city": "Delhi",
            "pincode": "110001",
            "birth_year": 1995,
            "bio": "I am a test client for the full flow test.",
            "hobbies": ["Reading", "Travel"],
        }, headers=h(token))
        assert res.status_code == 200
        assert res.json()["data"]["name"] == "Test Client"
        assert res.json()["data"]["city"] == "Delhi"
        # Profile not complete yet (no photo)
        assert res.json()["data"]["profile_completed"] is False

        # ── Step 4: Send OTP for phone verification ───────────────────────
        res = await client.post("/api/v1/auth/send-otp", json={
            "value": "9800000001",
            "identifier_type": "phone",
        })
        assert res.status_code == 200

        # Read OTP from DB
        otp = await get_latest_otp(db, "9800000001")
        assert otp is not None
        assert len(otp) == 6

        # ── Step 5: Verify Phone ──────────────────────────────────────────
        res = await client.post("/api/v1/auth/verify-phone", json={
            "otp": otp,
        }, headers=h(token))
        assert res.status_code == 200

        # Confirm phone verified
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["user"]["is_phone_verified"] is True

        # ── Step 6: Search KoPartners ─────────────────────────────────────
        res = await client.get("/api/v1/search/kopartners", headers=h(token))
        assert res.status_code == 200
        assert "kopartners" in res.json()["data"]

        # ── Step 7: List Bookings (empty) ─────────────────────────────────
        res = await client.get("/api/v1/bookings/my", headers=h(token))
        assert res.status_code == 200
        assert res.json()["data"]["bookings"] == []


# ══════════════════════════════════════════════════════════════════════════════
# FLOW 2: COMPLETE KOPARTNER JOURNEY
# ══════════════════════════════════════════════════════════════════════════════

class TestKoPartnerJourney:
    """Full KoPartner flow: register → profile → upgrade → verify membership status."""

    async def test_full_kopartner_flow(self, client: AsyncClient, db: AsyncSession, seed_services):
        # ── Step 1: Register ──────────────────────────────────────────────
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000010",
            "email": "kp_flow@test.com",
            "password": PWD,
        })
        assert res.status_code == 201
        token = res.json()["data"]["access_token"]
        user_id = res.json()["data"]["user"]["id"]

        # ── Step 2: Complete Profile ──────────────────────────────────────
        await client.put("/api/v1/user/me/profile", json={
            "name": "Test KoPartner",
            "city": "Mumbai",
            "pincode": "400001",
            "birth_year": 1990,
            "bio": "Professional companion for testing.",
            "hobbies": ["Music", "Cooking"],
        }, headers=h(token))

        # Manually set profile_photo in DB (simulating upload)
        from app.modules.user.models import Profile
        await db.execute(
            update(Profile)
            .where(Profile.user_id == user_id)
            .values(profile_photo="https://test.com/photo.jpg", profile_completed=True)
        )
        await db.commit()

        # Verify profile is complete
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["profile"]["profile_completed"] is True

        # ── Step 3: Upgrade to KoPartner ──────────────────────────────────
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [
                {"service_key": "elder_care", "custom_rate": 1200},
                {"service_key": "movie_companion"},
            ],
            "upi_id": "testkp@upi",
        }, headers=h(token))
        assert res.status_code == 200
        kp_data = res.json()["data"]
        assert kp_data["profile_activated"] is True  # Auto-activated on upgrade

        # Verify role changed
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["user"]["role"] == "kopartner"
        assert me.json()["data"]["kopartner_profile"] is not None
        assert me.json()["data"]["kopartner_profile"]["profile_activated"] is True
        assert me.json()["data"]["kopartner_profile"]["membership_paid"] is False

        # ── Step 4: Check membership status ───────────────────────────────
        res = await client.get("/api/v1/payments/membership-status", headers=h(token))
        assert res.status_code == 200


# ══════════════════════════════════════════════════════════════════════════════
# FLOW 3: BOOKING LIFECYCLE
# ══════════════════════════════════════════════════════════════════════════════

class TestBookingLifecycle:
    """Full booking flow: create → accept → complete with review."""

    async def test_booking_accept_complete_flow(self, client: AsyncClient, db: AsyncSession, seed_services):
        # ── Setup: Create client + KoPartner ──────────────────────────────
        # Client
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000020", "email": "bk_client@test.com", "password": PWD,
        })
        client_token = res.json()["data"]["access_token"]
        client_id = res.json()["data"]["user"]["id"]

        # KoPartner
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000021", "email": "bk_kp@test.com", "password": PWD,
        })
        kp_token = res.json()["data"]["access_token"]
        kp_id = res.json()["data"]["user"]["id"]

        # Complete client profile + verify
        from app.modules.user.models import Profile, KoPartnerProfile
        from app.modules.auth.models import User
        await db.execute(
            update(Profile).where(Profile.user_id == client_id)
            .values(name="Test Client", city="Delhi", pincode="110001",
                    birth_year=1995, bio="Client bio", profile_photo="https://test.com/c.jpg",
                    profile_completed=True)
        )
        await db.execute(
            update(User).where(User.id == client_id)
            .values(is_phone_verified=True, is_email_verified=True)
        )

        # Complete KP profile + upgrade
        await db.execute(
            update(Profile).where(Profile.user_id == kp_id)
            .values(name="KP Provider", city="Delhi", pincode="110001",
                    birth_year=1992, bio="Test KP", profile_photo="https://test.com/kp.jpg",
                    profile_completed=True)
        )
        await db.commit()

        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "elder_care"}],
        }, headers=h(kp_token))
        assert res.status_code == 200

        # Set membership_paid (simulating payment)
        await db.execute(
            update(KoPartnerProfile).where(KoPartnerProfile.user_id == kp_id)
            .values(membership_paid=True, profile_activated=True)
        )
        await db.commit()

        # ── Step 1: Create booking directly ───────────────────────────────
        res = await client.post("/api/v1/bookings", json={
            "kopartner_id": kp_id,
            "selected_services": [{"service_key": "elder_care"}],
            "preferred_date": "2026-06-01",
            "preferred_time": "14:00",
            "notes": "Test booking",
        }, headers=h(client_token))
        assert res.status_code == 201
        booking_id = res.json()["data"]["id"]
        assert res.json()["data"]["status"] == "pending"

        # ── Step 2: KoPartner sees the booking ────────────────────────────
        res = await client.get("/api/v1/bookings/my?role=kopartner", headers=h(kp_token))
        assert res.status_code == 200
        bookings = res.json()["data"]["bookings"]
        assert len(bookings) >= 1
        assert any(b["id"] == booking_id for b in bookings)

        # ── Step 3: KoPartner accepts ─────────────────────────────────────
        res = await client.post(f"/api/v1/bookings/{booking_id}/accept", headers=h(kp_token))
        assert res.status_code == 200

        # Verify status changed
        res = await client.get(f"/api/v1/bookings/{booking_id}", headers=h(kp_token))
        assert res.json()["data"]["status"] == "accepted"

        # ── Step 4: Client completes with review ──────────────────────────
        res = await client.post(f"/api/v1/bookings/{booking_id}/complete", json={
            "rating": 5,
            "review": "Excellent service! Very professional.",
        }, headers=h(client_token))
        assert res.status_code == 200

        # Verify final state
        res = await client.get(f"/api/v1/bookings/{booking_id}", headers=h(client_token))
        assert res.json()["data"]["status"] == "completed"
        assert res.json()["data"]["rating"] == 5
        assert res.json()["data"]["review"] == "Excellent service! Very professional."

    async def test_booking_reject_flow(self, client: AsyncClient, db: AsyncSession, seed_services):
        """KoPartner rejects a booking."""
        # Setup client + KP
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000030", "email": "rej_client@test.com", "password": PWD,
        })
        client_token = res.json()["data"]["access_token"]
        client_id = res.json()["data"]["user"]["id"]

        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000031", "email": "rej_kp@test.com", "password": PWD,
        })
        kp_token = res.json()["data"]["access_token"]
        kp_id = res.json()["data"]["user"]["id"]

        from app.modules.user.models import Profile, KoPartnerProfile
        from app.modules.auth.models import User
        # Client setup
        await db.execute(update(Profile).where(Profile.user_id == client_id).values(
            name="Rej Client", city="Pune", pincode="411001", birth_year=1994,
            bio="Client", profile_photo="https://test.com/rc.jpg", profile_completed=True))
        await db.execute(update(User).where(User.id == client_id).values(
            is_phone_verified=True, is_email_verified=True))
        # KP setup
        await db.execute(update(Profile).where(Profile.user_id == kp_id).values(
            name="Reject KP", city="Pune", pincode="411001", birth_year=1993,
            bio="Test", profile_photo="https://test.com/r.jpg", profile_completed=True))
        await db.commit()

        await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "movie_companion"}],
        }, headers=h(kp_token))
        await db.execute(update(KoPartnerProfile).where(KoPartnerProfile.user_id == kp_id).values(
            membership_paid=True, profile_activated=True))
        await db.commit()

        # Create booking
        res = await client.post("/api/v1/bookings", json={
            "kopartner_id": kp_id,
            "selected_services": [{"service_key": "movie_companion"}],
            "preferred_date": "2026-06-15",
            "preferred_time": "18:00",
        }, headers=h(client_token))
        assert res.status_code == 201
        booking_id = res.json()["data"]["id"]

        # KoPartner rejects
        res = await client.post(f"/api/v1/bookings/{booking_id}/reject", json={
            "reason": "Not available on that date",
        }, headers=h(kp_token))
        assert res.status_code == 200

        # Verify rejected
        res = await client.get(f"/api/v1/bookings/{booking_id}", headers=h(client_token))
        assert res.json()["data"]["status"] == "rejected"
        assert res.json()["data"]["rejection_reason"] == "Not available on that date"


# ══════════════════════════════════════════════════════════════════════════════
# FLOW 4: EMAIL VERIFICATION VIA OTP
# ══════════════════════════════════════════════════════════════════════════════

class TestEmailVerification:
    """Email OTP verification flow."""

    async def test_email_otp_verify(self, client: AsyncClient, db: AsyncSession):
        # Register
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000040",
            "email": "verify_email@test.com",
            "password": PWD,
        })
        token = res.json()["data"]["access_token"]

        # Confirm not verified
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["user"]["is_email_verified"] is False

        # Send OTP to email
        res = await client.post("/api/v1/auth/send-otp", json={
            "value": "verify_email@test.com",
            "identifier_type": "email",
        })
        assert res.status_code == 200

        # Read OTP from DB
        otp = await get_latest_otp(db, "verify_email@test.com")
        assert otp is not None

        # Verify email
        res = await client.post("/api/v1/auth/verify-email-otp", json={
            "otp": otp,
        }, headers=h(token))
        assert res.status_code == 200

        # Confirm verified
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["user"]["is_email_verified"] is True


# ══════════════════════════════════════════════════════════════════════════════
# FLOW 5: SECURITY — CONTACT INFO NEVER EXPOSED
# ══════════════════════════════════════════════════════════════════════════════

class TestSecurityContactHidden:
    """Verify phone/email never exposed in search or public profiles."""

    async def test_search_hides_contact(self, client: AsyncClient, db: AsyncSession, seed_services):
        # Create a fully active KoPartner
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9800000050", "email": "hidden@test.com", "password": PWD,
        })
        kp_token = res.json()["data"]["access_token"]
        kp_id = res.json()["data"]["user"]["id"]

        from app.modules.user.models import Profile, KoPartnerProfile
        await db.execute(
            update(Profile).where(Profile.user_id == kp_id)
            .values(name="Hidden KP", city="Bangalore", pincode="560001",
                    birth_year=1991, bio="Secret", profile_photo="https://test.com/h.jpg",
                    profile_completed=True)
        )
        await db.commit()
        await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "travel_partner"}],
        }, headers=h(kp_token))
        await db.execute(
            update(KoPartnerProfile).where(KoPartnerProfile.user_id == kp_id)
            .values(membership_paid=True, profile_activated=True)
        )
        await db.commit()

        # Search as another user
        res2 = await client.post("/api/v1/auth/register", json={
            "phone": "9800000051", "email": "searcher@test.com", "password": PWD,
        })
        searcher_token = res2.json()["data"]["access_token"]

        # Search
        res = await client.get("/api/v1/search/kopartners", headers=h(searcher_token))
        assert res.status_code == 200
        for kp in res.json()["data"]["kopartners"]:
            assert "phone" not in kp
            assert "email" not in kp

        # Profile detail
        res = await client.get(f"/api/v1/search/kopartners/{kp_id}", headers=h(searcher_token))
        assert res.status_code == 200
        profile_data = res.json()["data"]
        assert "phone" not in profile_data
        assert "email" not in profile_data
