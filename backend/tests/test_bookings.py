"""
Booking module tests — list services, create booking, accept, reject, complete.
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


class TestServiceCatalog:
    async def test_list_services(self, client: AsyncClient, seed_services):
        token = await register(client, "9200000001")
        res = await client.get("/api/v1/services", headers=headers(token))
        assert res.status_code == 200
        services = res.json()["data"]["services"]
        assert len(services) >= 3
        assert services[0]["key"] == "elder_care"
        assert services[0]["default_rate"] == 1000


class TestBookingList:
    async def test_list_bookings_empty(self, client: AsyncClient):
        token = await register(client, "9200000010")
        res = await client.get("/api/v1/bookings/my", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["bookings"] == []
        assert data["total"] == 0

    async def test_list_bookings_with_role_filter(self, client: AsyncClient):
        token = await register(client, "9200000011")
        res = await client.get("/api/v1/bookings/my?role=client", headers=headers(token))
        assert res.status_code == 200

    async def test_list_bookings_with_status_filter(self, client: AsyncClient):
        token = await register(client, "9200000012")
        res = await client.get("/api/v1/bookings/my?status=pending", headers=headers(token))
        assert res.status_code == 200

    async def test_list_bookings_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/bookings/my")
        assert res.status_code in [401, 403]


class TestBookingActions:
    async def test_accept_nonexistent_booking(self, client: AsyncClient):
        token = await register(client, "9200000020")
        res = await client.post("/api/v1/bookings/fake-id/accept", headers=headers(token))
        assert res.status_code == 404

    async def test_reject_nonexistent_booking(self, client: AsyncClient):
        token = await register(client, "9200000021")
        res = await client.post("/api/v1/bookings/fake-id/reject", json={
            "reason": "Not available",
        }, headers=headers(token))
        assert res.status_code == 404

    async def test_complete_nonexistent_booking(self, client: AsyncClient):
        token = await register(client, "9200000022")
        res = await client.post("/api/v1/bookings/fake-id/complete", json={
            "rating": 5, "review": "Great",
        }, headers=headers(token))
        assert res.status_code == 404

    async def test_accept_unauthenticated(self, client: AsyncClient):
        res = await client.post("/api/v1/bookings/fake-id/accept")
        assert res.status_code in [401, 403]
