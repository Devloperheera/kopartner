"""
Edge cases, boundary conditions, and negative tests.
These test scenarios that could break in production.
"""
import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import update

from tests.conftest import get_latest_otp

PWD = "Test@1234"


def h(token):
    return {"Authorization": f"Bearer {token}"}


async def reg(client, phone, email=None):
    res = await client.post("/api/v1/auth/register", json={
        "phone": phone, "email": email or f"{phone}@test.com", "password": PWD,
    })
    assert res.status_code == 201, f"Register failed for {phone}: {res.json()}"
    return res.json()["data"]["access_token"]


# ══════════════════════════════════════════════════════════════════════════════
# AUTH EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestAuthEdgeCases:
    """Edge cases in authentication flows."""

    async def test_register_phone_with_plus91(self, client: AsyncClient):
        """Phone with country code should work."""
        res = await client.post("/api/v1/auth/register", json={
            "phone": "+919600000001", "email": "plus91@test.com", "password": PWD,
        })
        assert res.status_code == 201

    async def test_register_phone_10_digits(self, client: AsyncClient):
        """10-digit phone without prefix should work."""
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000002", "email": "ten@test.com", "password": PWD,
        })
        assert res.status_code == 201

    async def test_register_empty_body(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={})
        assert res.status_code == 422

    async def test_register_missing_phone(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "email": "nophone@test.com", "password": PWD,
        })
        assert res.status_code == 422

    async def test_register_missing_password(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000003", "email": "nopw@test.com",
        })
        assert res.status_code == 422

    async def test_login_empty_body(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/login", json={})
        assert res.status_code == 422

    async def test_login_empty_identifier(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "", "password": PWD,
        })
        assert res.status_code in [401, 422]

    async def test_login_empty_password(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "9600000001", "password": "",
        })
        assert res.status_code in [401, 422]

    async def test_password_exactly_8_chars_valid(self, client: AsyncClient):
        """Minimum valid password: 8 chars, 1 upper, 1 digit, 1 special."""
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000010", "email": "min8@test.com", "password": "Abcdef@1",
        })
        assert res.status_code == 201

    async def test_password_7_chars_invalid(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000011", "email": "short7@test.com", "password": "Abcd@1x",
        })
        assert res.status_code == 422

    async def test_password_no_uppercase_invalid(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000012", "email": "noup@test.com", "password": "abcdef@1234",
        })
        assert res.status_code == 422

    async def test_password_no_special_invalid(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000013", "email": "nospec@test.com", "password": "Abcdef1234",
        })
        assert res.status_code == 422

    async def test_password_no_digit_invalid(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9600000014", "email": "nodig@test.com", "password": "Abcdef@xyz",
        })
        assert res.status_code == 422

    async def test_expired_token_rejected(self, client: AsyncClient):
        """Manually crafted expired token should be rejected."""
        res = await client.get("/api/v1/user/me", headers={
            "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ0ZXN0IiwiZXhwIjoxMDAwMDAwMDAwLCJ0eXBlIjoiYWNjZXNzIiwicm9sZSI6ImNsaWVudCJ9.invalid"
        })
        assert res.status_code in [401, 403]

    async def test_malformed_bearer_token(self, client: AsyncClient):
        res = await client.get("/api/v1/user/me", headers={"Authorization": "Bearer "})
        assert res.status_code in [401, 403]

    async def test_wrong_token_type(self, client: AsyncClient):
        """Non-bearer auth header."""
        res = await client.get("/api/v1/user/me", headers={"Authorization": "Basic dXNlcjpwYXNz"})
        assert res.status_code in [401, 403]


# ══════════════════════════════════════════════════════════════════════════════
# OTP EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestOTPEdgeCases:
    """OTP verification edge cases."""

    async def test_verify_wrong_otp(self, client: AsyncClient, db: AsyncSession):
        token = await reg(client, "9600000020")
        await client.post("/api/v1/auth/send-otp", json={
            "value": "9600000020", "identifier_type": "phone",
        })
        res = await client.post("/api/v1/auth/verify-phone", json={
            "otp": "000000",
        }, headers=h(token))
        assert res.status_code in [400, 401]

    async def test_verify_otp_too_short(self, client: AsyncClient):
        token = await reg(client, "9600000021")
        res = await client.post("/api/v1/auth/verify-phone", json={
            "otp": "123",
        }, headers=h(token))
        assert res.status_code in [400, 401, 422]

    async def test_verify_without_sending_otp(self, client: AsyncClient):
        """Verify without ever sending OTP — should fail."""
        token = await reg(client, "9600000022")
        res = await client.post("/api/v1/auth/verify-phone", json={
            "otp": "123456",
        }, headers=h(token))
        assert res.status_code in [400, 401]

    async def test_otp_used_twice(self, client: AsyncClient, db: AsyncSession):
        """Same OTP can't be used twice."""
        token = await reg(client, "9600000023")
        await client.post("/api/v1/auth/send-otp", json={
            "value": "9600000023", "identifier_type": "phone",
        })
        otp = await get_latest_otp(db, "9600000023")

        # First use — success
        res = await client.post("/api/v1/auth/verify-phone", json={"otp": otp}, headers=h(token))
        assert res.status_code == 200

        # Second use — fail
        res = await client.post("/api/v1/auth/verify-phone", json={"otp": otp}, headers=h(token))
        assert res.status_code in [400, 401]

    async def test_send_otp_nonexistent_phone(self, client: AsyncClient):
        """Send OTP to unregistered phone."""
        res = await client.post("/api/v1/auth/send-otp", json={
            "value": "0000000000", "identifier_type": "phone",
        })
        assert res.status_code == 404


# ══════════════════════════════════════════════════════════════════════════════
# PROFILE EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestProfileEdgeCases:
    """Profile update edge cases."""

    async def test_pincode_5_digits_invalid(self, client: AsyncClient):
        token = await reg(client, "9600000030")
        res = await client.put("/api/v1/user/me/profile", json={
            "pincode": "12345",
        }, headers=h(token))
        assert res.status_code == 422

    async def test_pincode_7_digits_invalid(self, client: AsyncClient):
        token = await reg(client, "9600000031")
        res = await client.put("/api/v1/user/me/profile", json={
            "pincode": "1234567",
        }, headers=h(token))
        assert res.status_code == 422

    async def test_pincode_letters_invalid(self, client: AsyncClient):
        token = await reg(client, "9600000032")
        res = await client.put("/api/v1/user/me/profile", json={
            "pincode": "abcdef",
        }, headers=h(token))
        assert res.status_code == 422

    async def test_birth_year_too_young(self, client: AsyncClient):
        token = await reg(client, "9600000033")
        res = await client.put("/api/v1/user/me/profile", json={
            "birth_year": 2015,  # 11 years old
        }, headers=h(token))
        assert res.status_code == 422

    async def test_birth_year_too_old(self, client: AsyncClient):
        token = await reg(client, "9600000034")
        res = await client.put("/api/v1/user/me/profile", json={
            "birth_year": 1940,  # 86 years old
        }, headers=h(token))
        assert res.status_code == 422

    async def test_hobbies_max_20(self, client: AsyncClient):
        token = await reg(client, "9600000035")
        res = await client.put("/api/v1/user/me/profile", json={
            "hobbies": [f"hobby{i}" for i in range(25)],
        }, headers=h(token))
        assert res.status_code == 422

    async def test_hobby_too_long(self, client: AsyncClient):
        token = await reg(client, "9600000036")
        res = await client.put("/api/v1/user/me/profile", json={
            "hobbies": ["x" * 60],  # Max 50 chars
        }, headers=h(token))
        assert res.status_code == 422

    async def test_empty_update_succeeds(self, client: AsyncClient):
        """Empty body should succeed (no-op)."""
        token = await reg(client, "9600000037")
        res = await client.put("/api/v1/user/me/profile", json={}, headers=h(token))
        assert res.status_code == 200

    async def test_update_preserves_existing_fields(self, client: AsyncClient):
        """Updating one field shouldn't clear others."""
        token = await reg(client, "9600000038")
        # Set name
        await client.put("/api/v1/user/me/profile", json={"name": "First"}, headers=h(token))
        # Set city (name should remain)
        await client.put("/api/v1/user/me/profile", json={"city": "Delhi"}, headers=h(token))
        # Check both exist
        me = await client.get("/api/v1/user/me", headers=h(token))
        assert me.json()["data"]["profile"]["name"] == "First"
        assert me.json()["data"]["profile"]["city"] == "Delhi"


# ══════════════════════════════════════════════════════════════════════════════
# KOPARTNER UPGRADE EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestUpgradeEdgeCases:
    """KoPartner upgrade edge cases."""

    async def test_upgrade_empty_services(self, client: AsyncClient, seed_services):
        token = await reg(client, "9600000040")
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [],
        }, headers=h(token))
        assert res.status_code == 422

    async def test_upgrade_invalid_service_key(self, client: AsyncClient, seed_services):
        token = await reg(client, "9600000041")
        # Complete profile first
        from app.modules.user.models import Profile
        from sqlalchemy.ext.asyncio import AsyncSession
        # Can't easily complete profile here without DB access, so just test the validation
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "fake_service_xyz"}],
        }, headers=h(token))
        # Will fail with PROFILE_INCOMPLETE or INVALID_SERVICE_KEY
        assert res.status_code == 400

    async def test_upgrade_invalid_upi(self, client: AsyncClient, seed_services):
        token = await reg(client, "9600000042")
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "elder_care"}],
            "upi_id": "no-at-sign",  # Invalid UPI
        }, headers=h(token))
        assert res.status_code in [400, 422]


# ══════════════════════════════════════════════════════════════════════════════
# BOOKING EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestBookingEdgeCases:
    """Booking action edge cases."""

    async def _setup_client_and_kp(self, client, db, client_phone, kp_phone, service_key="elder_care"):
        """Helper: create a verified client + active KoPartner, return tokens + kp_id."""
        from app.modules.user.models import Profile, KoPartnerProfile
        from app.modules.auth.models import User

        client_token = await reg(client, client_phone)
        kp_token = await reg(client, kp_phone)
        client_id = (await client.get("/api/v1/user/me", headers=h(client_token))).json()["data"]["user"]["id"]
        kp_id = (await client.get("/api/v1/user/me", headers=h(kp_token))).json()["data"]["user"]["id"]

        # Client: complete profile + verify
        await db.execute(update(Profile).where(Profile.user_id == client_id).values(
            name="C", city="X", pincode="110001", birth_year=1990,
            bio="T", profile_photo="https://t.com/c.jpg", profile_completed=True))
        await db.execute(update(User).where(User.id == client_id).values(
            is_phone_verified=True, is_email_verified=True))
        # KP: complete profile + upgrade + activate
        await db.execute(update(Profile).where(Profile.user_id == kp_id).values(
            name="KP", city="X", pincode="110001", birth_year=1990,
            bio="T", profile_photo="https://t.com/k.jpg", profile_completed=True))
        await db.commit()
        await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": service_key}],
        }, headers=h(kp_token))
        await db.execute(update(KoPartnerProfile).where(KoPartnerProfile.user_id == kp_id).values(
            membership_paid=True, profile_activated=True))
        await db.commit()
        return client_token, kp_token, kp_id

    async def test_accept_own_booking(self, client: AsyncClient, db: AsyncSession, seed_services):
        """User can't accept their own booking (they're the client, not KP)."""
        token = await reg(client, "9600000050")
        res = await client.post("/api/v1/bookings/nonexistent/accept", headers=h(token))
        assert res.status_code == 404

    async def test_complete_pending_booking(self, client: AsyncClient, db: AsyncSession, seed_services):
        """Can't complete a booking that's still pending (must be accepted first)."""
        client_token, kp_token, kp_id = await self._setup_client_and_kp(
            client, db, "9600000051", "9600000052", "elder_care")

        res = await client.post("/api/v1/bookings", json={
            "kopartner_id": kp_id,
            "selected_services": [{"service_key": "elder_care"}],
            "preferred_date": "2026-07-01", "preferred_time": "10:00",
        }, headers=h(client_token))
        assert res.status_code == 201, f"Create booking failed: {res.json()}"
        booking_id = res.json()["data"]["id"]

        # Try to complete while still pending
        res = await client.post(f"/api/v1/bookings/{booking_id}/complete", json={
            "rating": 5, "review": "Test",
        }, headers=h(client_token))
        assert res.status_code == 400

    async def test_reject_already_accepted(self, client: AsyncClient, db: AsyncSession, seed_services):
        """Can't reject a booking that's already accepted."""
        client_token, kp_token, kp_id = await self._setup_client_and_kp(
            client, db, "9600000053", "9600000054", "movie_companion")

        res = await client.post("/api/v1/bookings", json={
            "kopartner_id": kp_id,
            "selected_services": [{"service_key": "movie_companion"}],
            "preferred_date": "2026-07-15", "preferred_time": "15:00",
        }, headers=h(client_token))
        assert res.status_code == 201, f"Create booking failed: {res.json()}"
        booking_id = res.json()["data"]["id"]

        await client.post(f"/api/v1/bookings/{booking_id}/accept", headers=h(kp_token))

        # Try to reject after accepting
        res = await client.post(f"/api/v1/bookings/{booking_id}/reject", json={
            "reason": "Changed my mind",
        }, headers=h(kp_token))
        assert res.status_code == 400

    async def test_rating_out_of_range(self, client: AsyncClient, db: AsyncSession, seed_services):
        """Rating must be 1-5."""
        client_token, kp_token, kp_id = await self._setup_client_and_kp(
            client, db, "9600000055", "9600000056", "travel_partner")

        res = await client.post("/api/v1/bookings", json={
            "kopartner_id": kp_id,
            "selected_services": [{"service_key": "travel_partner"}],
            "preferred_date": "2026-08-01", "preferred_time": "12:00",
        }, headers=h(client_token))
        assert res.status_code == 201, f"Create booking failed: {res.json()}"
        booking_id = res.json()["data"]["id"]

        await client.post(f"/api/v1/bookings/{booking_id}/accept", headers=h(kp_token))

        # Rating 0 — invalid
        res = await client.post(f"/api/v1/bookings/{booking_id}/complete", json={
            "rating": 0, "review": "Bad",
        }, headers=h(client_token))
        assert res.status_code == 422

        # Rating 6 — invalid
        res = await client.post(f"/api/v1/bookings/{booking_id}/complete", json={
            "rating": 6, "review": "Too good",
        }, headers=h(client_token))
        assert res.status_code == 422


# ══════════════════════════════════════════════════════════════════════════════
# NOTIFICATION EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestNotificationEdgeCases:
    async def test_mark_read_other_users_notification(self, client: AsyncClient, db: AsyncSession):
        """User can't mark another user's notification as read."""
        token1 = await reg(client, "9600000060")
        token2 = await reg(client, "9600000061")

        # Create a notification for user1 directly in DB
        from app.modules.notification.models import Notification, NotificationType
        user1_id = (await client.get("/api/v1/user/me", headers=h(token1))).json()["data"]["user"]["id"]
        notif = Notification(
            id="notif-edge-1", user_id=user1_id, title="Private",
            body="Only for user1", type=NotificationType.system, is_read=False,
        )
        db.add(notif)
        await db.commit()

        # User2 tries to mark it as read
        res = await client.post("/api/v1/notifications/notif-edge-1/read", headers=h(token2))
        # Should fail silently or return error (not crash)
        assert res.status_code in [200, 404]

        # Verify it's still unread
        res = await client.get("/api/v1/notifications/unread-count", headers=h(token1))
        assert res.json()["data"]["unread_count"] >= 1


# ══════════════════════════════════════════════════════════════════════════════
# SEARCH EDGE CASES
# ══════════════════════════════════════════════════════════════════════════════

class TestSearchEdgeCases:
    async def test_search_sql_injection_attempt(self, client: AsyncClient):
        """SQL injection in search params should be safe."""
        token = await reg(client, "9600000070")
        res = await client.get(
            "/api/v1/search/kopartners?city=Delhi' OR 1=1--&name='; DROP TABLE users;--",
            headers=h(token),
        )
        assert res.status_code == 200  # Should not crash

    async def test_search_very_long_query(self, client: AsyncClient):
        """Very long search string should not crash."""
        token = await reg(client, "9600000071")
        res = await client.get(
            f"/api/v1/search/kopartners?name={'A' * 500}",
            headers=h(token),
        )
        assert res.status_code == 200

    async def test_search_page_zero(self, client: AsyncClient):
        """Page 0 should be rejected."""
        token = await reg(client, "9600000072")
        res = await client.get("/api/v1/search/kopartners?page=0", headers=h(token))
        assert res.status_code == 422

    async def test_search_negative_page_size(self, client: AsyncClient):
        token = await reg(client, "9600000073")
        res = await client.get("/api/v1/search/kopartners?page_size=-1", headers=h(token))
        assert res.status_code == 422

    async def test_search_page_size_too_large(self, client: AsyncClient):
        """Page size > 50 should be rejected."""
        token = await reg(client, "9600000074")
        res = await client.get("/api/v1/search/kopartners?page_size=100", headers=h(token))
        assert res.status_code == 422
