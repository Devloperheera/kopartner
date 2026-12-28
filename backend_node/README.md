# KoPartner Node Backend

This is an Express/Sequelize port of the FastAPI backend in `../backend`.

## Run

```bash
cd backend_node
cp .env.example .env
npm install
npm run dev
```

The Node database URL should use a Node-compatible scheme:

```env
DATABASE_URL=mysql://root:password@localhost:3306/kopartner_db
```

The models map to the existing FastAPI table names, so you can point this app at the same migrated MySQL database. Set `DB_SYNC=true` only for local scratch databases; production should keep using migrations.

## API

The port keeps the same response envelope and primary routes:

- `GET /health`
- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/login-otp`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/send-otp`
- `POST /api/v1/auth/verify-phone`
- `POST /api/v1/auth/verify-email-otp`
- `GET /api/v1/user/me`
- `PUT /api/v1/user/me/profile`
- `POST /api/v1/user/me/photo`
- `GET /api/v1/services`
- `GET /api/v1/bookings/my`
- `GET /api/v1/payments/plans`
- `POST /api/v1/payments/service`
- `POST /api/v1/payments/assign-booking`
- `GET /api/v1/search/kopartners`
- `GET /api/v1/notifications`
- Admin endpoints under `/api/v1/admin`

Cashfree calls are real when credentials are present. Without credentials, payment order/verify paths return mock successful data for local development.
