# Test Report

Run date: 2026-12-11

## Automated integration checks

Command: `npm test`

Result: **1 end-to-end integration test passed, 0 failed.** It starts an API process against a temporary SQLite database and verifies:

- Admin login and user registration OTP issuance
- Unverified login rejection, incorrect OTPs, resend cooldown, five-attempt lockout, successful verification, and expired-code rejection
- Admin event creation and duplicate event-code rejection
- Twenty additional demo events are seeded idempotently (24 upcoming events total)
- Admin can view purchaser name/email and booking details; non-admin access is rejected
- Admin-only user listing; admin accounts are protected; deletion removes the account and booking records, restores confirmed seats, and invalidates the removed user’s token
- Event search
- Rejection of a booking larger than available inventory
- Booking total calculation and confirmed status
- Rejection of cancellation by a different user
- Cancellation, duplicate-cancellation rejection, and seat restoration
- No `localStorage` or `sessionStorage` use in the app API and main UI

## Static checks

- `npm run typecheck` — passed
- `npm run lint` — passed
- `npm run build` — passed

Run all checks again after making changes. This report describes the checks currently implemented; it is not a claim of exhaustive coverage.
