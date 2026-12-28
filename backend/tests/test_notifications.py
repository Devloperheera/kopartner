"""
Notification module tests — list, unread count, mark read.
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


class TestNotificationList:
    async def test_list_notifications_empty(self, client: AsyncClient):
        token = await register(client, "9400000001")
        res = await client.get("/api/v1/notifications", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["notifications"] == []
        assert data["unread_count"] == 0

    async def test_list_notifications_with_filter(self, client: AsyncClient):
        token = await register(client, "9400000002")
        res = await client.get("/api/v1/notifications?is_read=false", headers=headers(token))
        assert res.status_code == 200

    async def test_list_notifications_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/notifications")
        assert res.status_code in [401, 403]


class TestUnreadCount:
    async def test_unread_count_zero(self, client: AsyncClient):
        token = await register(client, "9400000010")
        res = await client.get("/api/v1/notifications/unread-count", headers=headers(token))
        assert res.status_code == 200
        assert res.json()["data"]["unread_count"] == 0

    async def test_unread_count_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/notifications/unread-count")
        assert res.status_code in [401, 403]


class TestMarkRead:
    async def test_mark_read_nonexistent(self, client: AsyncClient):
        token = await register(client, "9400000020")
        res = await client.post("/api/v1/notifications/fake-id/read", headers=headers(token))
        # Should handle gracefully (not crash)
        assert res.status_code in [200, 404]

    async def test_mark_all_read(self, client: AsyncClient):
        token = await register(client, "9400000021")
        res = await client.post("/api/v1/notifications/read-all", headers=headers(token))
        assert res.status_code == 200

    async def test_mark_all_read_unauthenticated(self, client: AsyncClient):
        res = await client.post("/api/v1/notifications/read-all")
        assert res.status_code in [401, 403]
