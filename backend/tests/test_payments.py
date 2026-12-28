"""
Payment module tests — plans, membership status, transaction list.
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


class TestPlans:
    async def test_list_plans(self, client: AsyncClient):
        res = await client.get("/api/v1/payments/plans")
        assert res.status_code == 200
        # Plans may be empty if not seeded, but endpoint should work
        assert res.json()["success"] is True

    async def test_membership_status_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/payments/membership-status")
        assert res.status_code in [401, 403]

    async def test_membership_status_new_user(self, client: AsyncClient):
        token = await register(client, "9300000001")
        res = await client.get("/api/v1/payments/membership-status", headers=headers(token))
        assert res.status_code == 200


class TestTransactions:
    async def test_list_transactions_empty(self, client: AsyncClient):
        token = await register(client, "9300000010")
        res = await client.get("/api/v1/payments/my", headers=headers(token))
        assert res.status_code == 200
        data = res.json()["data"]
        assert data["transactions"] == []
        assert data["total"] == 0

    async def test_list_transactions_with_filters(self, client: AsyncClient):
        token = await register(client, "9300000011")
        res = await client.get("/api/v1/payments/my?type=membership&status=success", headers=headers(token))
        assert res.status_code == 200

    async def test_list_transactions_unauthenticated(self, client: AsyncClient):
        res = await client.get("/api/v1/payments/my")
        assert res.status_code in [401, 403]

    async def test_get_transaction_not_found(self, client: AsyncClient):
        token = await register(client, "9300000012")
        res = await client.get("/api/v1/payments/fake-id", headers=headers(token))
        assert res.status_code == 404


class TestPaymentCreation:
    async def test_create_membership_payment_not_kopartner(self, client: AsyncClient):
        """Client users can't create membership payments."""
        token = await register(client, "9300000020")
        res = await client.post("/api/v1/payments/membership", json={
            "plan_key": "1year",
        }, headers=headers(token))
        # Should fail — user is client, not kopartner
        assert res.status_code in [400, 403]

    async def test_create_booking_payment_missing_fields(self, client: AsyncClient):
        token = await register(client, "9300000021")
        res = await client.post("/api/v1/payments/booking", json={}, headers=headers(token))
        assert res.status_code == 422


class TestWebhook:
    async def test_webhook_empty_body(self, client: AsyncClient):
        """Webhook should handle empty/invalid payloads gracefully."""
        res = await client.post("/api/v1/payments/webhook", content=b"{}")
        assert res.status_code == 200  # Always returns 200 OK

    async def test_webhook_invalid_signature(self, client: AsyncClient):
        """Webhook with invalid signature should return 400."""
        res = await client.post(
            "/api/v1/payments/webhook",
            content=b'{"type": "PAYMENT_SUCCESS", "data": {"order": {"order_id": "fake"}}}',
            headers={
                "x-cashfree-timestamp": "123",
                "x-cashfree-signature": "invalid",
            },
        )
        assert res.status_code == 400
