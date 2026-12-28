"""
Auth module tests — registration, login, tokens, OTP, password flows.
Covers: unit, integration, edge cases, sanity.
"""
import pytest
from httpx import AsyncClient


# ══════════════════════════════════════════════════════════════════════════════
# REGISTRATION
# ══════════════════════════════════════════════════════════════════════════════

class TestRegister:
    """Registration endpoint tests."""

    async def test_register_success(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000001",
            "email": "user1@test.com",
            "password": "Test@1234",
        })
        assert res.status_code == 201
        data = res.json()
        assert data["success"] is True
        assert "access_token" in data["data"]
        assert "refresh_token" in data["data"]
        assert data["data"]["user"]["phone"] == "9000000001"
        assert data["data"]["user"]["role"] == "client"
        assert data["data"]["user"]["is_active"] is True

    async def test_register_duplicate_phone(self, client: AsyncClient):
        # First register
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000002",
            "email": "user2@test.com",
            "password": "Test@1234",
        })
        # Duplicate
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000002",
            "email": "user2b@test.com",
            "password": "Test@1234",
        })
        assert res.status_code == 409
        assert res.json()["success"] is False

    async def test_register_duplicate_email(self, client: AsyncClient):
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000003",
            "email": "dup@test.com",
            "password": "Test@1234",
        })
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000004",
            "email": "dup@test.com",
            "password": "Test@1234",
        })
        assert res.status_code == 409

    async def test_register_short_password(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000005",
            "email": "short@test.com",
            "password": "123",
        })
        assert res.status_code == 422  # Validation error

    async def test_register_invalid_phone(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "123",
            "email": "inv@test.com",
            "password": "Test@1234",
        })
        assert res.status_code == 422

    async def test_register_invalid_email(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000006",
            "email": "not-an-email",
            "password": "Test@1234",
        })
        assert res.status_code == 422

    async def test_register_creates_profile(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/register", json={
            "phone": "9000000007",
            "email": "profile@test.com",
            "password": "Test@1234",
        })
        token = res.json()["data"]["access_token"]
        # Check profile exists
        me = await client.get("/api/v1/user/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["data"]["profile"] is not None
        assert me.json()["data"]["profile"]["profile_completed"] is False


# ══════════════════════════════════════════════════════════════════════════════
# LOGIN
# ══════════════════════════════════════════════════════════════════════════════

class TestLogin:
    """Login endpoint tests."""

    async def test_login_with_phone(self, client: AsyncClient):
        # Register first
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000010",
            "email": "login1@test.com",
            "password": "Test@1234",
        })
        # Login
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "9000000010",
            "password": "Test@1234",
        })
        assert res.status_code == 200
        assert res.json()["data"]["access_token"]
        assert res.json()["data"]["user"]["phone"] == "9000000010"

    async def test_login_with_email(self, client: AsyncClient):
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000011",
            "email": "login2@test.com",
            "password": "Test@1234",
        })
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "login2@test.com",
            "password": "Test@1234",
        })
        assert res.status_code == 200
        assert res.json()["data"]["user"]["email"] == "login2@test.com"

    async def test_login_wrong_password(self, client: AsyncClient):
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000012",
            "email": "wrong@test.com",
            "password": "Test@1234",
        })
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "9000000012",
            "password": "WrongPass",
        })
        assert res.status_code == 401

    async def test_login_nonexistent_user(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "0000000000",
            "password": "Test@1234",
        })
        assert res.status_code == 401

    async def test_login_returns_terms_accepted(self, client: AsyncClient):
        await client.post("/api/v1/auth/register", json={
            "phone": "9000000013",
            "email": "terms@test.com",
            "password": "Test@1234",
        })
        res = await client.post("/api/v1/auth/login", json={
            "identifier": "9000000013",
            "password": "Test@1234",
        })
        assert "terms_accepted" in res.json()["data"]["user"]
        assert res.json()["data"]["user"]["terms_accepted"] is False


# ══════════════════════════════════════════════════════════════════════════════
# TOKEN REFRESH
# ══════════════════════════════════════════════════════════════════════════════

class TestTokenRefresh:
    """Token refresh tests."""

    async def test_refresh_success(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000020",
            "email": "refresh@test.com",
            "password": "Test@1234",
        })
        refresh_token = reg.json()["data"]["refresh_token"]

        res = await client.post("/api/v1/auth/refresh", json={
            "refresh_token": refresh_token,
        })
        assert res.status_code == 200
        assert "access_token" in res.json()["data"]

    async def test_refresh_invalid_token(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/refresh", json={
            "refresh_token": "invalid-token-here",
        })
        assert res.status_code in [401, 403]

    async def test_refresh_revoked_token(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000021",
            "email": "revoked@test.com",
            "password": "Test@1234",
        })
        refresh_token = reg.json()["data"]["refresh_token"]

        # Logout (revokes token)
        await client.post("/api/v1/auth/logout", json={"refresh_token": refresh_token})

        # Try to use revoked token
        res = await client.post("/api/v1/auth/refresh", json={
            "refresh_token": refresh_token,
        })
        assert res.status_code in [401, 403]


# ══════════════════════════════════════════════════════════════════════════════
# LOGOUT
# ══════════════════════════════════════════════════════════════════════════════

class TestLogout:
    """Logout tests."""

    async def test_logout_success(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000030",
            "email": "logout@test.com",
            "password": "Test@1234",
        })
        refresh_token = reg.json()["data"]["refresh_token"]

        res = await client.post("/api/v1/auth/logout", json={
            "refresh_token": refresh_token,
        })
        assert res.status_code == 200
        assert res.json()["success"] is True


# ══════════════════════════════════════════════════════════════════════════════
# CHANGE PASSWORD
# ══════════════════════════════════════════════════════════════════════════════

class TestChangePassword:
    """Change password tests."""

    async def test_change_password_success(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000140",
            "email": "chpw@test.com",
            "password": "OldPass@123",
        })
        assert reg.status_code == 201, f"Register failed: {reg.json()}"
        token = reg.json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        res = await client.post("/api/v1/auth/change-password", json={
            "old_password": "OldPass@123",
            "new_password": "NewPass@456",
        }, headers=headers)
        assert res.status_code == 200

        # Login with new password
        login = await client.post("/api/v1/auth/login", json={
            "identifier": "9000000140",
            "password": "NewPass@456",
        })
        assert login.status_code == 200

    async def test_change_password_wrong_old(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000141",
            "email": "chpw2@test.com",
            "password": "Test@1234",
        })
        assert reg.status_code == 201, f"Register failed: {reg.json()}"
        token = reg.json()["data"]["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        res = await client.post("/api/v1/auth/change-password", json={
            "old_password": "Wrong@Old1",
            "new_password": "NewPass@456",
        }, headers=headers)
        assert res.status_code in [400, 401]

    async def test_change_password_unauthenticated(self, client: AsyncClient):
        res = await client.post("/api/v1/auth/change-password", json={
            "old_password": "Test@1234",
            "new_password": "NewPass456",
        })
        assert res.status_code in [401, 403]


# ══════════════════════════════════════════════════════════════════════════════
# PROTECTED ROUTES
# ══════════════════════════════════════════════════════════════════════════════

class TestProtectedRoutes:
    """Ensure protected routes reject unauthenticated requests."""

    async def test_get_me_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/user/me")
        assert res.status_code in [401, 403]

    async def test_get_me_invalid_token(self, client: AsyncClient):
        res = await client.get("/api/v1/user/me", headers={"Authorization": "Bearer invalid"})
        assert res.status_code in [401, 403]

    async def test_get_me_authenticated(self, client: AsyncClient):
        reg = await client.post("/api/v1/auth/register", json={
            "phone": "9000000050",
            "email": "me@test.com",
            "password": "Test@1234",
        })
        token = reg.json()["data"]["access_token"]
        res = await client.get("/api/v1/user/me", headers={"Authorization": f"Bearer {token}"})
        assert res.status_code == 200
        assert res.json()["data"]["user"]["phone"] == "9000000050"
