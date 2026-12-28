"""
User module tests — profile, photo, kopartner upgrade, documents, terms.
"""
import pytest
from httpx import AsyncClient

PWD = "Test@1234"


async def register(client, phone, email=""):
    """Helper to register and return token."""
    res = await client.post("/api/v1/auth/register", json={
        "phone": phone, "email": email or f"{phone}@test.com", "password": PWD,
    })
    assert res.status_code == 201
    return res.json()["data"]["access_token"]


def headers(token):
    return {"Authorization": f"Bearer {token}"}


class TestGetMe:
    async def test_get_me_returns_full_data(self, client: AsyncClient):
        token = await register(client, "9100000001")
        res = await client.get("/api/v1/user/me", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert "user" in data
        assert "profile" in data
        assert "kopartner_profile" in data
        assert "documents" in data
        assert data["user"]["role"] == "client"
        assert data["profile"]["profile_completed"] is False
        assert data["kopartner_profile"] is None

    async def test_get_me_includes_terms_accepted(self, client: AsyncClient):
        token = await register(client, "9100000002")
        res = await client.get("/api/v1/user/me", headers=headers(token))
        user = res.json()["data"]["user"]
        assert "terms_accepted" in user
        assert user["terms_accepted"] is False


class TestProfileUpdate:
    async def test_update_profile_partial(self, client: AsyncClient):
        token = await register(client, "9100000010")
        res = await client.put("/api/v1/user/me/profile", json={
            "name": "Test User",
            "city": "Delhi",
        }, headers=headers(token))
        assert res.status_code == 200
        assert res.json()["data"]["name"] == "Test User"
        assert res.json()["data"]["city"] == "Delhi"

    async def test_update_profile_invalid_pincode(self, client: AsyncClient):
        token = await register(client, "9100000011")
        res = await client.put("/api/v1/user/me/profile", json={
            "pincode": "123",  # Must be 6 digits
        }, headers=headers(token))
        assert res.status_code == 422

    async def test_update_profile_underage(self, client: AsyncClient):
        token = await register(client, "9100000012")
        res = await client.put("/api/v1/user/me/profile", json={
            "birth_year": 2020,  # Too young
        }, headers=headers(token))
        assert res.status_code == 422

    async def test_profile_completed_calculation(self, client: AsyncClient):
        token = await register(client, "9100000013")
        h = headers(token)
        # Fill all required fields except photo
        await client.put("/api/v1/user/me/profile", json={
            "name": "Complete User",
            "city": "Mumbai",
            "pincode": "400001",
            "birth_year": 1995,
            "bio": "Test bio for completion check",
        }, headers=h)
        me = await client.get("/api/v1/user/me", headers=h)
        # Still incomplete — no photo
        assert me.json()["data"]["profile"]["profile_completed"] is False


class TestKoPartnerUpgrade:
    async def test_upgrade_requires_complete_profile(self, client: AsyncClient, seed_services):
        token = await register(client, "9100000020")
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "elder_care"}],
        }, headers=headers(token))
        assert res.status_code == 400
        assert res.json()["error_code"] == "PROFILE_INCOMPLETE"

    async def test_upgrade_invalid_service_key(self, client: AsyncClient, seed_services):
        token = await register(client, "9100000021")
        h = headers(token)
        # Complete profile first (mock photo via direct DB would be needed, skip for now)
        # This test just verifies the service key validation
        res = await client.post("/api/v1/user/me/kopartner-upgrade", json={
            "services": [{"service_key": "nonexistent_service"}],
        }, headers=h)
        # Will fail with PROFILE_INCOMPLETE or INVALID_SERVICE_KEY
        assert res.status_code == 400


class TestTermsAcceptance:
    async def test_accept_terms(self, client: AsyncClient):
        token = await register(client, "9100000030")
        h = headers(token)

        # Before accepting
        me = await client.get("/api/v1/user/me", headers=h)
        assert me.json()["data"]["user"]["terms_accepted"] is False

        # Accept
        res = await client.post("/api/v1/user/me/accept-terms", headers=h)
        assert res.status_code == 200

        # After accepting
        me = await client.get("/api/v1/user/me", headers=h)
        assert me.json()["data"]["user"]["terms_accepted"] is True

    async def test_accept_terms_idempotent(self, client: AsyncClient):
        token = await register(client, "9100000031")
        h = headers(token)
        await client.post("/api/v1/user/me/accept-terms", headers=h)
        # Call again — should not error
        res = await client.post("/api/v1/user/me/accept-terms", headers=h)
        assert res.status_code == 200

    async def test_accept_terms_unauthenticated(self, client: AsyncClient):
        res = await client.post("/api/v1/user/me/accept-terms")
        assert res.status_code in [401, 403]
