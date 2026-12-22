# 13. Architecture and Phase 1 plan

This answers the *Wekabag Roadmap and Functional Specification* (the spec), which is now the source of truth. It covers what already exists, the architecture, the gaps, the risks, the decisions I need from the business, the database and sign-in design, how the rules are enforced, and the Phase 1 milestones.

Nothing in Phase 2 is built until Phase 1 is finished and approved.

Open decisions and defaults are kept in [ASSUMPTIONS.md](ASSUMPTIONS.md).

---

## 1. Where the project stands today

A large part of Phase 1 already exists and works against the practice database. I keep it and harden it. I don't rewrite it.

| Area | What exists | Spec section |
|---|---|---|
| Stack | Next.js 16 (App Router, server actions), React 19, TypeScript, Supabase Postgres and Auth, Netlify hosting. Only 3 runtime packages | 11 |
| Customer site | Booking page with sizes, live quote, hold, M-Pesa/card checkout (Pesapal sandbox), ticket page with QR, extend, cancel | 3.1 B, D, E, F, G |
| Guest access | Booking link signed with a server key and a version number, so an old link can be revoked | 3.1 G |
| Staff | Sign-in, daily desk (arrivals, late, stored, collected), search, check-in with tags, check-out, walk-ins, counter payments (Paystack prompt, cash), cash count, messages inbox | 4 |
| Owner | Overview, bookings, reports, team (lock out, sign out everywhere), shop settings, message templates, add a shop | 5 |
| Capacity | Shelves per bag size (25/18/10), holds count against space, locked database transaction stops two people taking the last shelf | 6.3 |
| Money | Whole shillings, price stored per bag at booking time, payment confirmed only after a server-to-server status check, signed webhooks, `provider_ref` unique | 6.4, 8.1 |
| Security | RLS on every table with no public policies, all writes through checked database functions, service key server-only, nonce CSP, rate limits on quote, hold and sign-in | 11.2 |
| Tests | 30 unit tests (`npm test`); database tests in `scripts/*.test.mjs` against a real database | 14 |

**Live database (2026-12-22):** backed up, then cleaned to one shop (Nairobi CBD, its 3 bag sizes, 53 spaces) with no bookings. Its structure still matches the live site (`main`, 31 commits behind). The newer database changes (hourly prices, settings, templates, shelves) go live together with the next release of the code, so the live site never runs against a database it doesn't understand.

## 2. Gaps against the spec

| # | Spec asks for | Today | Phase 1 milestone |
|---|---|---|---|
| G1 | Named permissions (`booking.check_in`…) checked in server and database | Two roles, `staff` and `owner`, checked in code | M1 |
| G2 | Staff limited to assigned locations | Staff see every shop | M1 |
| G3 | Audit log with before/after and reason for sensitive actions | `events` per booking only; settings changes not logged | M1 |
| G4 | MFA for administrators | Password only | M1 |
| G5 | Holiday/exception hours, time zone per location, location statuses draft/active/temporarily unavailable/inactive | Weekly hours, closed weekdays, draft/open/closed, Nairobi hard-coded | M2 |
| G6 | Business settings (hold time, lead time, minimum duration, policies) that change backend behaviour | Fixed in SQL (10-minute hold, 30-day maximum, 2-hour no-show grace) | M2 |
| G7 | Idempotency key on booking creation | Rate limit only; a double tap within limits can make two holds | M3 |
| G8 | Price snapshot and accepted-policy version with timestamp | Price per bag stored; policy not stored | M3 |
| G9 | One transition service for booking status; `exception` state | Each function changes status itself; no exception state | M3 |
| G10 | Payment attempts, payments and refunds kept apart | One `payments` table; refunds are negative rows marked by hand | M4 |
| G11 | Provider refunds, reconciliation of missing callbacks, payment after hold expiry goes to an exception queue | Manual "mark refunded"; recheck route exists; late payment handling partial | M4 |
| G12 | Customer can find a lost booking safely | Only the original link | M5 |
| G13 | Each physical bag has its own record, status and custody history; partial collection | Tags on `booking_bags`; check-out releases the whole booking | M6 |
| G14 | Incidents with category, severity, photos, owner, status | A condition note per bag only | M6 |
| G15 | Notification log with attempts, retries, template version | `messages` with status; no retry queue | M7 |
| G16 | Documented metric formulas; exception queue for admins | Metrics on screen, formulas undocumented | M7 |
| G17 | Backups and tested restore, monitoring | Free plan has no backups; no error tracking | M0, M8 |

## 3. Architecture

```mermaid
flowchart LR
    C[Customer browser] -->|HTTPS| N[Next.js on Netlify]
    S[Staff and admin browser] -->|HTTPS, session cookie| N
    N -->|server only, secret key| D[(Supabase Postgres)]
    N -->|server only| A[Supabase Auth]
    N <-->|server-to-server status check| P[Pesapal / Paystack]
    P -->|signed callback| N
    N <-->|signed webhook| W[WhatsApp Cloud API]
    N --> E[Email provider]
    J[Scheduled jobs] --> N
```

**Rules that shape everything**

1. **The browser never talks to the database.** Every read and write goes through server code holding the secret key. RLS stays on with no public policies, so a leaked public key reads nothing.
2. **Business rules live in Postgres functions**, not React. Capacity, pricing, holds, check-in, check-out, payments and refunds are each one database function that locks, checks and writes in one transaction. Server actions only check the session, validate input and call the function.
3. **Every sensitive function checks permission itself** (`public.can(actor, 'payment.refund', location)`), so a bug in a page cannot skip the check.
4. **Providers sit behind small adapters** in `lib/` (`payments.ts`, `chat.ts`, an email adapter later), so one can be swapped without touching booking logic.
5. **Append-only history.** Booking events, custody events and audit logs are only ever inserted.

**Domains** follow spec 11.1. In this repo they map to:

| Domain | Database | Server code |
|---|---|---|
| Identity and permissions | `staff`, `roles`, `role_permissions`, `staff_locations` | `lib/staff.ts`, `lib/session.ts` |
| Locations and hours | `locations`, `location_hour_exceptions` | `app/staff/locations` |
| Availability and pricing | `bag_sizes`, `quote()`, `room_short()` | `app/book/actions.ts` |
| Booking lifecycle | `bookings`, `booking_events`, `move_booking()` | `lib/booking.ts` |
| Payments and refunds | `payment_attempts`, `payments`, `refunds` | `lib/payments.ts`, `app/api/*` |
| Bags and custody | `bags`, `custody_events` | `app/staff/b/[code]` |
| Incidents | `incidents`, private photo bucket | `app/staff/incidents` (new) |
| Notifications | `notifications`, `message_templates` | `lib/chat.ts`, email adapter |
| Reporting | read-only views | `app/staff/reports` |
| Audit | `audit_logs` | written inside database functions |

**Folder structure.** I keep the current layout (`app/`, `lib/`, `supabase/migrations/`, `scripts/`, `docs/`). The spec's suggested `src/features/...` tree would be a wholesale move with no technical gain, and the spec says not to restructure without one.

## 4. Database design

I extend the existing tables instead of starting over, so live data and working code survive. Column names follow what exists (`drop_at`, `pick_at`) rather than the spec's (`dropoff_at`, `collection_at`); the meaning is the same.

```mermaid
erDiagram
    locations ||--o{ bag_sizes : prices
    locations ||--o{ location_hour_exceptions : has
    locations ||--o{ staff_locations : staffed_by
    staff ||--o{ staff_locations : works_at
    roles ||--o{ role_permissions : grants
    staff }o--|| roles : has
    locations ||--o{ bookings : receives
    bookings ||--|{ bags : contains
    bookings ||--o{ booking_events : records
    bags ||--o{ custody_events : records
    bookings ||--o{ payment_attempts : tries
    payment_attempts ||--o| payments : succeeds_as
    payments ||--o{ refunds : refunded_by
    bookings ||--o{ incidents : may_have
    bags ||--o{ incidents : may_have
    bookings ||--o{ notifications : sends
    staff ||--o{ audit_logs : performs
```

| Table | Change | Notes |
|---|---|---|
| `locations` | Add `slug`, `timezone` (default `Africa/Nairobi`), `public_phone`; status becomes `draft`, `active`, `paused`, `inactive` | Soft-deactivate only; deactivating with future bookings returns a list to resolve |
| `location_hour_exceptions` | New: `date`, `opens_at`, `closes_at`, `is_closed`, `reason` | Quote and walk-in respect it |
| `bag_sizes` | Keep as the pricing rule per location and size: `hourly_price`, `shelves`, `rank`; add `active` | Price changes never touch existing bookings, which keep their own snapshot |
| `business_settings` | New key/value with `updated_by`: hold minutes, minimum hours, lead time, booking window, no-show grace, late grace, cancellation rule | No secrets here; those stay in environment variables |
| `roles`, `permissions`, `role_permissions` | New, seeded with `staff` and `owner` and the 14 spec permissions | `public.can()` reads them |
| `staff_locations` | New: which shops a staff member works at | Owners see all |
| `bookings` | Add `idempotency_key` (unique), `price_snapshot` jsonb, `policy_version`, `policy_accepted_at`, `customer_email`; statuses add `exception` | `confirmed` already means paid or pay-at-shop approved |
| `bags` | `booking_bags` gains `bag_tag` (unique for ever, e.g. `WB-7K3Q9`), `status` (`expected`, `stored`, `released`, `missing`, `damaged`), `shelf_size_id`, `checked_in_at/by`, `checked_out_at/by` | The short shelf label (S12) stays for staff; the tag is the permanent ID |
| `booking_events` | `events` gains `from_status`, `to_status`, `metadata` | Insert only |
| `custody_events` | New, one row per bag per action | Insert only |
| `payment_attempts` | New: provider, `provider_ref` (unique), `idempotency_key`, amount, status, safe metadata | One per prompt or checkout |
| `payments` | Becomes successful money only: `provider_transaction_id` unique, amount, `paid_at` | Existing rows migrated |
| `refunds` | New: amount, reason, status (`requested`, `pending`, `succeeded`, `failed`), `provider_refund_id`, `requested_by` | Database check: refunds never exceed paid minus refunded |
| `incidents` | New, fields from spec 4.8 | Photos in a private bucket, read with short signed links |
| `notifications` | `messages` gains `event_type`, `template_key`, `template_version`, `attempt_count`, `last_error` | A failed message never undoes a booking or custody action |
| `audit_logs` | New: actor, action, entity, `before_data`, `after_data`, reason | Written by every settings, role, refund, override and closure function |

Money stays in whole shillings (`integer`), which is exact; KES prices have no cents. All times are `timestamptz` (UTC) and shown in the location's time zone.

## 5. Sign-in and permissions

**Staff and admins (kept, strengthened)**
- Identity: Supabase Auth email and password. Passwords never touch my tables.
- Session: my own signed, `httpOnly`, `secure` cookie lasting one shift (8 hours). On every request the server re-reads the `staff` row, so locking someone out or signing them out everywhere takes effect at once.
- Add: TOTP two-step sign-in for owners (Supabase Auth MFA), and permission keys instead of role checks: `await need(staff, "booking.check_in", locationId)` in server code, and `public.can()` inside the database function.
- Staff cannot change their own role, and an owner cannot remove the last owner.

**Customers (D6)**
- Guest checkout stays. The booking link is signed and versioned, so it can't be guessed and can be revoked.
- Optional account. First sign-in: phone number plus a 6-digit code by WhatsApp (SMS or email as fallback). Codes expire in 10 minutes, are rate-limited and stored only as a hash.
- After that the customer can add a password, a passkey (fingerprint or face on their phone, using the WebAuthn standard), or both. A passkey never leaves their phone; Wekabag stores only its public key.
- The account keeps name, phone, booking history and which ID type they used, never the ID number. The customer can update it or delete it.
- Customers and staff use separate session cookies, so a customer account can never open staff pages.
- Which library handles passkeys is checked in M5; I won't write my own cryptography.

## 6. How the important rules are enforced

**Security**
- Server-only secrets; the client bundle is checked for key names before each release.
- Every server action starts with `requireStaff()` plus a permission check; every database function checks again.
- Input validated on the server (length, format, ranges) before the database, then again inside the function.
- Rate limits on sign-in, quote, hold, payment start, booking lookup and code requests (the `allow_hit` limiter already exists).
- Nonce CSP, `SameSite` cookies and server actions' origin check cover XSS and CSRF; parameters are always sent as values, never pasted into SQL.
- Signed webhooks are checked before the body is read (Paystack, WhatsApp already do this).

**Booking availability**
- Capacity is counted per bag size: stored bags, confirmed bookings and unexpired holds whose time overlaps.
- `create_hold` locks the location row, recounts and inserts in one transaction, so two people cannot take the last shelf. M3 adds a test that fires 20 holds at once at one free shelf and expects exactly one to succeed.
- Holds expire after the configured minutes and stop counting at once. A scheduled job marks them expired.
- The idempotency key from the form makes a refresh or double tap return the same booking.
- Changing times or bags re-runs the same check.
- **Live shelf alerts (D18).** While the booking page is open it asks the server for free shelves for the chosen hours every 15 seconds, and again when the tab comes back into view. The answer holds counts only, never anyone's booking. When a size reaches its last shelf the card says "Only 1 left"; if someone holds it, "Someone is paying for the last one"; once it is taken, "Just taken" and the + button closes. A hold that expires frees the shelf, so the card reopens on the next check. The desk gets an alert when a size is full. I use short polling rather than a live database connection because the browser must never connect to the database, and Netlify functions can't keep connections open.

**Payment verification**
- A redirect proves nothing. The booking turns `confirmed` only when the server has asked the provider directly and the provider says paid, or a signed callback has been checked and then confirmed with the same status query.
- `provider_ref` is unique and `record_payment` is idempotent, so repeated callbacks change nothing the second time.
- Payment arrives after the hold expired: if the shelves are still free, confirm; if not, the booking goes to `exception` and a refund is raised for the owner to approve.
- A job re-checks attempts still pending after 5 minutes, so a lost callback cannot leave money unmatched.
- Refunds: the owner picks full or partial and gives a reason; the database checks the amount; one confirmation step; the provider call carries an idempotency key; status shows pending until the provider confirms.

## 7. Risks

| Risk | Effect | What I do |
|---|---|---|
| Free Supabase plan has no backups and pauses when quiet | Data loss, site asleep for a prospect | M0: nightly `pg_dump` to private storage plus a tested restore; paid plan before any real pilot |
| Live data runs with real money only after business registration with Pesapal/Paystack and Safaricom | Can't take live payments | Keep sandbox; list onboarding steps; decision D10 |
| WhatsApp test number sends to 5 numbers; email needs a domain | Customers won't get messages | Message preview screen stays; email adapter ready for a domain |
| Server code runs in Ohio (Netlify free) | Slower pages in Nairobi | Database in US East to keep the database round trip short; revisit when live |
| Practice database (mock) can drift from real Postgres | Tests pass but live fails | Every migration also runs against a Supabase branch or local Postgres; database tests in `scripts/` run there |
| The pending one-shop migration deletes data for ever | Lost history | Apply only with your yes; take a dump first |
| One secret key reaches everything | A server bug could expose data | Permission checks inside database functions; no key in the browser; audit log |
| Spec asks for lime accent; current design is Sky blue | Inconsistent direction | Decision D11 |

## 8. Going live (D1: real business)

Wekabag is built as a real business, but runs on test accounts until the client approves. Every outside service gets a place in the settings and environment variables (`.env.example` lists them all with placeholder values), so going live means swapping test keys for live ones, not changing code. Legal pages are written as drafts and clearly marked until a lawyer approves them.

These steps wait for the client's approval; most need the client, not code.

| Step | Who | Why |
|---|---|---|
| Register the business and get a KRA PIN | You | Payment providers and Safaricom require it |
| Supabase paid plan (about 25 USD a month; check the current price) | You sign up, I set up | Daily backups and no pausing |
| Pesapal live merchant account and/or Paystack Kenya live account, M-Pesa Till or Paybill | You | Real payments |
| WhatsApp Business verification and approved message templates | You | Messages to any customer, not 5 test numbers |
| Own domain and email sending set up on it | You buy, I set up | Receipts and booking emails |
| Register with the Office of the Data Protection Commissioner as a data controller | You | Kenya Data Protection Act |
| Terms, privacy notice, cancellation and unclaimed-bag policy reviewed by a lawyer | You | I write drafts; I don't invent legal terms |
| Trademark search for "Wekabag" | You | Before public launch |
| Error tracking and uptime alerts | I set up | Know about failures before customers do |
| Insurance for bags in custody | You | Damage and loss claims |

## 9. Phase 1 milestones

Each milestone ends with: type check, unit tests, database tests against a real Postgres, a production build, and a browser check on phone and desktop. I commit on the `merged` branch and push to `main` only with your yes.

| Milestone | Builds | Done when |
|---|---|---|
| **M0 Foundation** | This document, ASSUMPTIONS.md, `.env.example` with a placeholder for every live and test service, draft legal pages marked DRAFT, one `npm run check` (type check, tests, build), a real test database (Supabase branch or local), nightly backup script and restore test, error logging without personal data | Migrations run cleanly on the test database; restore works; no secrets in the repo or client bundle |
| **M1 Access and audit** | Roles, permissions, `public.can()`, staff-to-shop assignment, `audit_logs`, owner two-step sign-in | Staff can't open or act on an unassigned shop (tested in the database); every sensitive action leaves an audit row |
| **M2 Locations and settings** | Location statuses and time zone, holiday hours, `business_settings` read by the database functions, closure with future bookings shows what to resolve | Changing hold minutes or minimum hours changes real behaviour; a closed day can't be booked |
| **M3 Booking engine** | Idempotency key, price and policy snapshot, one `move_booking` transition guard, `exception` state, concurrency test, minimum duration and quick picks (2 h, 6 h, until closing, 24 h, custom), 7-day longest stay, every started hour charged with no daily cap (D5), live shelf alerts | 20 parallel holds for 1 shelf give exactly 1; a double submit gives 1 booking; every status change goes through the guard |
| **M4 Payments** | Split attempts, payments and refunds (data migrated), pending recheck job, late-payment exception, provider refund if the sandbox supports it (otherwise a recorded manual refund with reference) | Duplicate callbacks change nothing; refunds can't exceed what was paid; sandbox cases pass and are written down |
| **M5 Customer self-service** | Optional account (phone code, then password and/or passkey), find my booking by code, cancellation by policy, receipt, clear payment vs booking status | A customer can't see another's booking; codes can't be guessed or used twice |
| **M6 Custody** | Permanent bag tags, per-bag status, custody events, partial collection, count mismatch at the counter, check-out verification, incidents with private photos | Every stored bag has a unique tag and a full history; a released bag can't be released again; two staff can't release the same bag |
| **M7 Admin and finance** | Refund workflow with confirmation, metric definitions page, notification log with retries, customer records and privacy deletion, exception queue | The owner can run the shop with no database edits; each metric has a written formula |
| **M8 QA and pilot** | End-to-end tests of the main journeys, accessibility pass, phone layouts, backup restore drill, pilot checklist | The spec's section 14 checks pass |

**Order:** M0 and M1 first, because every later milestone needs permissions and the audit log. M3 and M4 come before M5 and M6 because custody and self-service depend on reliable booking and payment state.

**M0 done (2026-12-22):** `npm run check` runs type check, tests (including every migration and a restore drill on a throwaway Postgres), the production build and a secrets scan. `npm run backup` saves the live data; `scripts/restore-sql.mjs` turns a backup into SQL that puts it back. Today's live backup was restored in full in a drill. `.env.example` lists every service with placeholders. Draft terms and privacy pages are at `/terms` and `/privacy`. Still open from M0: a separate test Supabase project for `npm run check:db` (needs you to create it), and error alerts (a go-live step).

**M1 done (2026-12-22, not yet on the live site):** staff work only at the shops the owner ticks for them on the Team tab; every list, search and booking page follows that, and the database refuses any staff action at another shop. What staff may do is one list in `public.can()` (ASSUMPTIONS F9). Refunds, cancellations, no-shows, counter payments, cash counts, shop settings, team changes and message wording each leave a row in `audit_logs` with the state before and after, and no names or phone numbers. That table can't be changed or emptied, even by the server. Owners turn on two-step sign-in (an authenticator app) before they can use the dashboard. Tested on the throwaway database in `test/access.test.mjs`.

**M2 done (2026-12-22, not yet on the live site):** the booking rules read `business_settings` (hold minutes, shortest and longest stay, how far ahead), which the owner changes on Settings → Shop. Holidays and special hours per shop replace the weekly hours for that day, through one `open_at()` check used by new bookings and by more time. Shops can be paused or closed for good, and Settings → Shop lists every booking still to come that the hours or status no longer fit. Each shop has a time zone the booking rules use (screens still show Nairobi time). Tested in `test/settings.test.mjs`.

**M3 done (2026-12-22, not yet on the live site):** one database guard for every booking status change, a new exception status, double-submit protection, the accepted terms saved per booking, no daily cap, 15 minutes' late grace, quick time picks and live "1 shelf left" / "just taken" notices on the booking page. Tested in `test/engine.test.mjs`, including 20 tries for the last shelf.

**M4 done (2026-12-22, not yet on the live site):** a `refunds` table (method, reference, staff; append-only; never more than the payment, enforced in the database), refunds marked before M4 moved into it, late payments with no room go to `exception`, provider reversals write a refund row, and the owner's refund step asks for how it was sent and the reference. The 15-minute recheck job already existed. Tested in `test/payments.test.mjs` (repeated notices change nothing; refunds can't exceed what was paid). Not done: provider refunds (needs a paid sandbox payment to test) and a separate attempts table.

**M5 done (2026-12-22, not yet on the live site):** optional customer accounts (`customers`, `login_codes`; WhatsApp code then optional password; signed session cookie with a version for "sign out everywhere"), the Account page with bookings for that phone only, details, password, sign out and delete, Find my booking by code and phone, the D2 cancellation fee, booking and payment status shown apart, and a receipt. Tested in `test/customers.test.mjs`. Not done: passkeys.

**M6 done (2026-12-22, not yet on the live site):** each bag has its own status and custody history (`custody_events`, append-only), tags unique among bags in care and fixed once in, bag count checked at check-in, bags handed back one by one with the customer check recorded (`release_bags`, which locks the booking so two staff can't release the same bag), and incidents with private photos (`incidents`, `incident_photos`, a private storage bucket). Tested in `test/custody.test.mjs`. Not done: instant alert for critical incidents.

**M7 done:** an Admin page for the owner with the problems queue, the message log with retries, customer records with deletion on request, and a page that writes out how each number is worked out.

**M8 done:** every spec section 14 check is mapped to its test, new tests fill the gaps, every screen passed an accessibility and phone-width check, the restore drill passed, and the pilot checklist is written. See `docs/14-acceptance-and-pilot.md`.

**Next:** the pilot checklist, item by item, with your yes.
