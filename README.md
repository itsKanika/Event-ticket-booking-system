# EventHub - Event Ticket Booking System

A full-stack ticket booking app: a React single-page frontend backed by a REST API and a PostgreSQL database. Users browse and search upcoming events, book tickets and cancel bookings; admins manage the event catalogue and seat inventory. Seat counts stay correct even when many people book at the same moment.

## Demo






https://github.com/user-attachments/assets/455fd8a4-8a0b-43ba-a6b7-10a0c20c7ad6



## Features

- **Auth** - register and log in with JWT; passwords hashed with bcrypt; public sign-up can only ever create regular users
- **Events** - browse upcoming events; search by name/venue, category, date range and price range
- **Booking** - book tickets (whole number, at least 1, never more than the seats left); view and cancel your own bookings
- **Admin** - create, edit and delete events, and add seats; event codes are unique (case-insensitive)
- **Safe inventory** - booking and cancellation run in database transactions; no overselling under concurrent requests

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| Backend | Node.js 18+, Express 5, TypeScript, zod validation |
| Database | PostgreSQL 14+ (plain SQL migrations, `pg` driver) |
| Tests | Vitest + Supertest against a real PostgreSQL database |

## Requirements

- Node.js 18 or newer and npm
- PostgreSQL 14 or newer (use the included Docker Compose file, or any local/hosted Postgres)

No external API keys are needed.

## Run locally

```sh
# 1. Database (skip if you already have Postgres)
docker compose up -d db

# 2. Backend
cd backend
cp .env.example .env          # set JWT_SECRET (32+ chars) and DATABASE_URL if different
npm install
npm run db:migrate            # creates the tables from migrations/*.sql
npm run db:seed               # admin account (+ demo data when SEED_DEMO_DATA=true)
npm run dev                   # http://localhost:4000

# 3. Frontend (new terminal)
cd frontend
cp .env.example .env          # VITE_API_BASE_URL=http://localhost:4000
npm install
npm run dev                   # http://localhost:5173
```

Without `VITE_API_BASE_URL` the frontend falls back to an offline preview mode (a banner says so).

**Seeded development accounts** (`npm run db:seed`, change them in `backend/.env`; demo data is never created in production):

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@eventhub.test` | `Admin@12345` |
| Customer | `demo@eventhub.test` | `Demo@12345` |

Using a hosted database (Supabase, Neon, Render...)? Set `DATABASE_URL` to its connection string and `DATABASE_SSL=true`, then run the same migrate/seed commands.

## Configuration (`backend/.env`)

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | - | PostgreSQL connection string (required) |
| `DATABASE_SSL` | `false` | `true` for hosted databases that require TLS |
| `JWT_SECRET` | - | Signing secret, at least 32 characters (required) |
| `JWT_EXPIRES_IN` | `7d` | Token lifetime |
| `PORT` | `4000` | API port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origin(s), comma separated |
| `BCRYPT_ROUNDS` | `10` | Password hashing cost |
| `REQUIRE_AUTH_FOR_READS` | `false` | `true` makes event browsing require a token too |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_NAME` | see `.env.example` | Admin account created by `db:seed` |
| `SEED_DEMO_DATA` | `true` in `.env.example` | Adds a demo customer and sample events (ignored in production) |

The environment is validated at start-up; a missing or weak value stops the server with a clear message.

## API

Send protected requests with `Authorization: Bearer <token>`. Errors always look like `{ "message": "...", "code": "...", "details": [...] }`.

| Method & path | Access | Description |
| --- | --- | --- |
| `POST /api/auth/register` | public | `{ name, email, password }` -> `201 { token, user }` |
| `POST /api/auth/login` | public | `{ email, password }` -> `{ token, user }` |
| `GET /api/events` | public* | Upcoming events, soonest first (`limit`, `offset`) |
| `GET /api/events/search` | public* | Filters: `name` (matches name/venue/code), `venue`, `category`, `startDate`, `endDate`, `minPrice`, `maxPrice`, `includePast` |
| `POST /api/events` | admin | Create an event (future date required) |
| `PUT /api/events/:id` | admin | Update an event (partial updates allowed) |
| `DELETE /api/events/:id` | admin | Delete; blocked while an upcoming event has confirmed bookings |
| `POST /api/events/:id/add-seats` | admin | `{ seats }` adds to the available seats |
| `POST /api/events/:id/book` | user | `{ tickets }` -> `201` booking |
| `GET /api/bookings/me` | user | My bookings, newest first |
| `POST /api/bookings/:id/cancel` | user (owner) | Cancel and return the seats |
| `GET /api/health` | public | Liveness + database check |

\* Browsing is public by default so visitors can see events before signing up; set `REQUIRE_AUTH_FOR_READS=true` to protect it.

Status codes: `400` validation, `401` missing/invalid token, `403` not allowed (non-admin, or cancelling someone else's booking), `404` not found, `409` conflicts (duplicate event code, sold out, not enough seats, event already started, already cancelled).

## Design notes

- **Layers**: routes -> services (business rules) -> repositories (SQL). Dependencies are injected from one composition root (`backend/src/container.ts`), so services are unit-tested with in-memory fakes.
- **No overselling**: reserving seats is a single conditional `UPDATE ... WHERE seats_available >= n` inside the booking transaction. Cancelling row-locks the booking, so double cancels succeed once and seats return once.
- **Price at booking time**: bookings store `price_per_ticket` and `total_price` (computed in SQL `NUMERIC`), so later price edits never change past bookings.
- **Security**: bcrypt hashes, JWT (HS256, expiry), parameterised SQL with escaped `LIKE` patterns, helmet, CORS allow-list, request size limit, rate-limited auth routes, no account enumeration on login.
- **Time zones**: all times are stored as UTC instants; the frontend converts to and from the user's local time.

## Project structure

```
backend/
  migrations/      SQL schema (applied by npm run db:migrate)
  src/
    routes/        HTTP layer          services/      business rules
    repositories/  SQL access          schemas/       zod validation
    middleware/    auth, errors        db/            pool, migrations, seed
  tests/           unit/ + integration/
frontend/          React + Vite app
docker-compose.yml local PostgreSQL
TEST_REPORT.md     latest test and coverage report
prompts/           AI session histories (see below)
```

## Testing

```sh
cd backend
npm test                # run everything (needs the Postgres from docker compose)
npm run test:coverage   # with coverage
npm run test:report     # regenerate ../TEST_REPORT.md
```

Integration tests use a separate database (`eventhub_test` by default, override with `TEST_DATABASE_URL`); its schema is rebuilt from the real migrations on every run. Create it once with `createdb eventhub_test` (or `docker compose exec db createdb -U eventhub eventhub_test`).

The suite was written test-first (see the red/green commits in `git log`): 181 tests, ~97% statement coverage, including concurrency tests (20 buyers racing for 5 seats). Details in [TEST_REPORT.md](TEST_REPORT.md).

## My AI Usage

The starter frontend came from Bolt.new. I used Claude (Anthropic) to read the assessment and the starter app, design and implement the Express + PostgreSQL backend test-first, connect the frontend to it (date/time handling, debounced search, session expiry), and write the migrations, seed script and docs. AI sped up scaffolding and helped enumerate edge cases; I reviewed the generated code, ran the checks, and I am responsible for understanding and explaining the final design and its limitations.

Commits that AI helped write carry a `Co-Authored-By` trailer. The original, unedited chat exports belong in [`prompts/`](prompts/), as the assessment requires.

## Known limitations

- Admins see upcoming events only in the management list (past events are hidden by the API unless `includePast=true` is used).
- No payment step and no email confirmations; JWTs are stateless, so a token stays valid until it expires.
- No refresh tokens or password reset.
