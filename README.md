# EventHub Ticket Booking

A React single page app backed by a REST API and persistent SQLite database. The backend implements JWT authentication, admin event management, event search, transactional seat booking and cancellation, and server-side validation. The browser does not store app data or credentials in local or session storage. The access token remains in memory until sign out or page refresh.

All ticket, booking, and price-filter displays use Indian rupees (₹). Existing numeric prices are displayed as rupees without conversion.

## Requirements

Node.js 20 or newer and npm. No external API key or hosted database is needed; SQLite is created locally at `data/eventhub.sqlite`.

## Run locally

```sh
npm install
npm run server
```

In another terminal:

```sh
npm run dev
```

The frontend uses `VITE_API_BASE_URL` from `.env` to connect to the API. The backend is at `http://localhost:3000`; Vite serves the app at `http://localhost:5173`. The database schema is in `server/sql/schema.sql` and runs automatically at startup. User accounts, events, and bookings are stored in the SQLite file at `data/eventhub.sqlite` by default; set `DATABASE_PATH` to move it. Admin Studio lists accounts under **Registered users**. Deleting a regular account removes its booking records and returns seats from confirmed bookings to inventory. Admin accounts are protected from deletion in this screen.

A new database is initialized with preview accounts: `demo@northstar.test` / `demo123` and `admin@northstar.test` / `admin123`, plus 24 sample events (the original four and 20 additional upcoming events). Change or remove these development accounts before deploying. New registrations always receive the user role; grant admin access through the database only.

New registrations must verify their email with a six-digit code. OTPs are sent through SMTP and are never displayed in the UI. For local email delivery, copy `.env.example` to `.env` and configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_FROM`. For Gmail, use `smtp.gmail.com`, port `587`, and a Google App Password (never your normal account password). Without SMTP, signup returns an error. Automated tests explicitly enable a development-only OTP response; `ENABLE_DEV_OTP=true` is for local testing only and is disabled by default and in production. Production startup requires a 32+ character `JWT_SECRET`, complete SMTP settings, and `CLIENT_ORIGIN`; SMTP connectivity and authentication are checked before the API starts. Codes expire after 10 minutes, allow five attempts, and can be resent after a 60-second cooldown.

## API

- `POST /api/auth/register`, `POST /api/auth/login`
- `GET /api/events`, `GET /api/events/search`
- Admin: `POST /api/events`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`, `GET /api/admin/bookings`, `GET /api/admin/users`, `DELETE /api/admin/users/:id`
- Authenticated: `POST /api/events/:id/book`, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`
- `GET /api/health`

Send protected requests with `Authorization: Bearer <token>`. Search accepts `name`, `venue`, `category`, `startDate`, `endDate`, `minPrice`, and `maxPrice`. Booking and cancellation update seat counts in SQLite transactions. Event codes are unique case-insensitively. The admin purchases view shows purchaser name/email, event, ticket count, amount, status, and purchase time; the route is admin-only.

## My AI Usage

The supplied starter frontend came from Bolt.new. I used OpenAI Codex to read the assessment, inspect that app, design and implement the Express and SQLite backend, connect the UI to it, remove browser storage, and create and run integration checks. I also used Codex to debug implementation and setup issues and prepare the run documentation. AI sped up scaffolding and helped catch API contract mismatches; I reviewed and changed the generated code, ran the checks, and am responsible for understanding and explaining the final design and limitations. I did not use Gemini for this implementation.

The original, unedited AI chat exports are not included in this repository yet. The assessment requires every AI session’s complete original history in `prompts/`; retrospective notes are not a substitute. Add the Codex export and any genuine Bolt.new or Gemini histories you can export before submission. Redact credentials and private details as allowed by the brief.

## Verification

`npm test` passed (1 integration test, 0 failures); `npm run typecheck`, `npm run lint`, and `npm run build` also passed. The integration suite uses a temporary SQLite file and removes it after running. See [TEST_REPORT.md](TEST_REPORT.md) for coverage details.

## Screenshot

![EventHub running locally](screenshots/events-home.png)

