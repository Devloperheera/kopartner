"""
Search module tests — kopartner discovery, profile detail.
"""
import pytest
from httpx import AsyncClient

PWD = "Test@1234"


async def register(client, phone):
    res = await client.post("/api/v1/auth/register", json={
        "phone": phone, "email": f"{phone}@test.com", "password": PWD,
    })
    assert res.status_code == 201
    return res.json()["data"]["access_token"]


def headers(token):
    return {"Authorization": f"Bearer {token}"}


class TestSearchKoPartners:
    async def test_search_returns_results(self, client: AsyncClient):
        token = await register(client, "9500000001")
        res = await client.get("/api/v1/search/kopartners", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert "kopartners" in data
        assert "total" in data
        assert isinstance(data["kopartners"], list)

    async def test_search_with_filters(self, client: AsyncClient):
        token = await register(client, "9500000002")
        res = await client.get("/api/v1/search/kopartners?city=Delhi&service=elder_care", headers=headers(token))
        assert res.status_code == 200
        assert "kopartners" in res.json()["data"]

    async def test_search_pagination(self, client: AsyncClient):
        token = await register(client, "9500000003")
        res = await client.get("/api/v1/search/kopartners?page=1&page_size=5", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert "page" in data
        assert "page_size" in data

    async def test_search_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/search/kopartners")
        assert res.status_code in [401, 403]

    async def test_search_does_not_expose_contact(self, client: AsyncClient):
        """Search results must NEVER contain phone or email."""
        token = await register(client, "9500000004")
        res = await client.get("/api/v1/search/kopartners", headers=headers(token))
        assert res.status_code == 200
        for kp in res.json()["data"]["kopartners"]:
            assert "phone" not in kp
            assert "email" not in kp


class TestKoPartnerProfileDetail:
    async def test_profile_not_found(self, client: AsyncClient):
        token = await register(client, "9500000010")
        res = await client.get("/api/v1/search/kopartners/nonexistent-id", headers=headers(token))
        assert res.status_code == 404

    async def test_profile_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/search/kopartners/some-id")
        assert res.status_code in [401, 403]
