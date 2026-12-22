# TableEase – Restaurant Table Reservation & Management System

TableEase is a full-stack MERN SaaS platform where diners discover restaurants, check real-time table availability, and reserve specific tables, while restaurant owners and super admins manage venues, floor tables, reservations, and platform analytics.

---

## Key Features

- **Role-Based Access Control**: `CUSTOMER`, `OWNER`, and `SUPER_ADMIN` roles with independent layouts and strict backend authorization + resource ownership validation.
- **Authentication & Security**: JWT Bearer authentication with `tokenVersion` revocation on logout/password reset, `bcrypt` password hashing, Zod validation, `helmet`, CORS, and route rate limiting.
- **Concurrency-Safe Transactional Booking Engine**: Uses MongoDB multi-document transactions (`session.withTransaction`) paired with WiredTiger table-level write-locks (`bookingLockVersion`) and partial unique indexes so concurrent requests cannot double-book overlapping intervals.
- **Timezone-Aware Availability**: Evaluates operating days, hours, past slots, and cancellation deadlines in each restaurant's IANA timezone via Luxon.
- **Three Dedicated Dashboards**:
  - **Customer**: Discovery filters (`cuisine`, `location`, `priceRange`, `search`), live time-slot & table-type selector, confirmation view, Upcoming/Past/Cancelled tabs, cancellation cutoff enforcement, and profile settings.
  - **Restaurant Owner**: KPI overview, monthly booking calendar, reservation filters/search, status workflow (`Confirm`, `Reject`, `Complete`, `No-Show`), restaurant creation/photo upload, and table management.
  - **Super Admin**: Platform-wide analytics, user status/role management, and restaurant visibility controls.
- **In-App Notifications**: Stored in MongoDB for booking creation, confirmation, cancellation, and status updates, with unread badge counts and mark-as-read actions.

---

## Prerequisites

- **Node.js** `>= 20.x`
- **npm** `>= 10.x`
- **MongoDB** `>= 7.x` running as a **Replica Set** (`rs0`) for multi-document ACID transactions.

### Local MongoDB Replica Set Quick Start

```bash
mongod --replSet rs0 --dbpath ~/tableease-mongo --port 27018 --bind_ip 127.0.0.1
# First time only, in another terminal:
mongosh "mongodb://127.0.0.1:27018" --eval "rs.initiate()"
```

In MongoDB Compass, connect with `mongodb://127.0.0.1:27018/?replicaSet=rs0`. The `tableease` database appears after the backend first writes data (for example, when registering a user). This uses port `27018` so it can run alongside an existing MongoDB server on port `27017`.

---

## Installation & Execution

### 1. Backend

```bash
cd backend
cp .env.example .env
npm install
```

Optionally seed a `SUPER_ADMIN` account (defaults: `admin@tableease.com` / `Admin@12345`, configurable via `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`):

```bash
npm run seed:admin
```

Start the API server:

```bash
npm run dev
# Runs on http://localhost:5000
```

New reservations are confirmed automatically when an active table is available; overlapping reservations are rejected. Email and SMS delivery are optional integrations and require provider credentials in `backend/.env`:

- **Email (SMTP):** set `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, and `MAIL_FROM`.
- **SMS (Twilio):** set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and either `TWILIO_MESSAGING_SERVICE_SID` (recommended) or `TWILIO_FROM` to a Twilio-owned SMS-capable number. Customer phone numbers must use E.164 format (for example, `+14155550123`). A regular phone number that is not provisioned in the Twilio account cannot be used as the sender.

Twilio trial accounts cannot use Messaging Services and may send only from a Twilio-provisioned trial sender to verified recipient numbers. Upgrade the account and provision an SMS-capable number or Messaging Service before expecting production SMS. A Messaging Service SID starts with `MG`; the Account SID starts with `AC` and must not be used as `TWILIO_MESSAGING_SERVICE_SID`.

Customers can add or correct their phone number under **Profile & Security**. The number must include its country calling code (for example, `+919876543210`) for Twilio SMS delivery. Restart the backend after editing `.env`; provider delivery failures are logged in the backend terminal and do not roll back a booking.

With SMTP configured, the owner receives an email for each new booking, and the customer receives a confirmation and cancellation email. With Twilio configured, the customer receives booking and cancellation SMS messages. The owner also receives an email when a customer cancels. In-app notifications continue to work independently; missing provider settings or delivery failures do not undo a booking.

Run the backend test suite (Vitest + Supertest + `MongoMemoryReplSet`):

```bash
npm test
```

### 2. Frontend

```bash
cd frontend
cp .env.example .env
npm install
npm run dev
# Runs on http://localhost:5173
```

Build frontend for production:

```bash
npm run build
```

---

## API Overview (`/api/v1`)

| Module | Endpoints |
|---|---|
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/me/password`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| **Restaurants** | `GET /restaurants`, `GET /restaurants/:id`, `GET /restaurants/:id/availability`, `GET /restaurants/owner/mine`, `GET /restaurants/owner/:id`, `POST /restaurants`, `PATCH /restaurants/:id`, `PATCH /restaurants/:id/status`, `POST /restaurants/:id/images`, `DELETE /restaurants/:id/images` |
| **Tables** | `GET /restaurants/:restaurantId/tables`, `POST /restaurants/:restaurantId/tables`, `PATCH /restaurants/:restaurantId/tables/:tableId`, `PATCH /restaurants/:restaurantId/tables/:tableId/status`, `DELETE /restaurants/:restaurantId/tables/:tableId` |
| **Bookings** | `POST /bookings`, `GET /bookings/my`, `GET /bookings/:id`, `PATCH /bookings/:id/cancel`, `GET /bookings/restaurant/:restaurantId`, `GET /bookings/restaurant/:restaurantId/calendar`, `PATCH /bookings/:id/status` |
| **Notifications** | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` |
| **Admin** | `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `PATCH /admin/users/:id/role`, `GET /admin/restaurants`, `PATCH /admin/restaurants/:id/status` |
