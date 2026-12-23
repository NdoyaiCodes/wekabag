# Acceptance checks and pilot checklist (M8)

Written 2026-12-22. Part 1 shows where each of the spec's section 14 checks is proven. Part 2 is what must be true before the first real customer.

`npm run check` runs the tests in `lib/` and `test/` on a throwaway database. The tests in `scripts/` run with `npm run check:db` against a separate test project. Nothing touches the live database.

## Part 1: The spec's checks and where each is proven

### 14.1 Customer journey

| Check | Proven by |
|---|---|
| Search an active shop and a valid time | `test/settings.test.mjs` (closed days, special hours, shortest and longest stay); `test/engine.test.mjs` (impossible requests) |
| Results show live availability | The booking form asks the database for each time (`getQuote`); checked in the browser on 2026-12-22 |
| Full price before paying | `test/engine.test.mjs` (every started hour, no daily cap); the total shows on the form before the pay button |
| A verified payment confirms one booking | `scripts/payments.test.mjs` (success confirms once, however often it is reported); `test/payments.test.mjs` (the same notice three times counts once) |
| A failed payment confirms nothing | `scripts/payments.test.mjs` (failure keeps the hold; a wrong amount never confirms) |
| Customers see only their own bookings | Ticket links are signed: a changed or swapped link gets "not found" (checked 2026-12-22); `lib/session.test.mjs`; `test/customers.test.mjs` (a code works only for its own phone) |
| Cancellation and refunds follow the policy | `test/customers.test.mjs` (D2: full refund up to 1 hour before, 50 KSh kept in the last hour) |

### 14.2 Capacity and concurrency

| Check | Proven by |
|---|---|
| The last shelf can't be taken twice | `test/engine.test.mjs` (the last shelf goes to exactly one of 20 tries) |
| An active hold counts | `test/acceptance.test.mjs` |
| An expired hold no longer counts | `test/acceptance.test.mjs` |
| A change re-checks space | `test/acceptance.test.mjs` (more time is refused when someone else has the shelf) |
| A closed shop or day can't be booked | `test/settings.test.mjs` (closed day; closing a day or the whole shop) |
| Time-zone edges | `lib/stats.test.mjs` (days follow Nairobi time, not the server's); `lib/booking.test.mjs` (shop time) |

### 14.3 Staff custody

| Check | Proven by |
|---|---|
| Staff find the booking | Search by code, phone, name or bag tag (`app/staff/data.ts`); checked in the browser |
| No check-in when unpaid or cancelled | `scripts/counter.test.mjs` (no check-in until paid and tagged); `test/engine.test.mjs` (status guard) |
| Every bag gets its own tag | `test/custody.test.mjs` (a tag is unique among bags in care) |
| Every check-in and hand-over is recorded | `test/custody.test.mjs` (the history test) |
| A bag not in care can't be handed over | `test/custody.test.mjs` (no double release) |
| Partial collection keeps the rest visible | `test/custody.test.mjs`; checked in the browser |
| Staff work only at their own shops | `test/access.test.mjs` (staff can act at their own shop and not at another) |

### 14.4 Admin and finance

| Check | Proven by |
|---|---|
| Owner manages shops and hours | `test/settings.test.mjs` |
| Owner manages staff access | `test/access.test.mjs` |
| A refund can't exceed what was paid | `test/payments.test.mjs` (never more than was paid) |
| A refund can't be recorded twice | `test/acceptance.test.mjs` (a second click does nothing) |
| Payments, refunds and totals add up | `test/acceptance.test.mjs` (money in minus money back is what we keep) |
| Reports use written definitions | The "How each number is worked out" page (Admin) |
| Sensitive actions are logged with who and why | `test/access.test.mjs` (history rows with before and after, no personal details); `test/custody.test.mjs` (owner override needs a written reason) |

### 14.5 Security and reliability

| Check | Proven by |
|---|---|
| Customer data kept apart (database level) | `test/migrations.test.mjs` (every table has row-level security; the public roles can run no function); signed ticket links |
| Staff kept to their shops (database level) | `test/access.test.mjs` (the server can't skip a guard by calling the original function) |
| No secrets in the code or the browser | `scripts/check-secrets.mjs`, part of `npm run check` |
| Webhook signatures are checked | `lib/signature.test.mjs`; unsigned Paystack and WhatsApp notices were refused (401) on 2026-12-22. Pesapal notices carry no signature, so the app asks Pesapal for the payment's status before trusting it |
| Rate limits on sensitive actions | `test/customers.test.mjs` (codes are rate limited); `allow()` limits staff and customer sign-in, codes, passwords, booking holds, quotes, payments, search, messages and retries |
| Backups restore | `test/restore.test.mjs`; restore drill below |
| Errors are visible without personal details | Server logs record only an error code or message, never names, phones or bodies (`console.error` calls in `app/api` and `lib`) |

### Accessibility and phone layout (checked 2026-12-22)

Every screen was checked for: a page language, labels on every field, names on every button and link, image descriptions, one main heading with no skipped levels, tap targets of at least 24 px, duplicate ids, text contrast of at least 4.5 to 1 in both themes, and a visible keyboard focus ring.

What was fixed:
- main headings on the booking page, the counter and the owner overview (read by screen readers, not shown);
- a skipped heading level on Shops;
- taller links on Admin;
- the faint grey text, the light-theme blue and the light-theme amber, which were below 4.5 to 1.

At phone width (375 px), nothing runs off the side of any screen. The Reports header was fixed so it wraps instead of spilling over.

Not checked by a person: a real screen reader (VoiceOver or TalkBack) and a real phone. Do both in the pilot.

## End-to-end journeys and crash checks (2026-12-22)

`test/journeys.test.mjs` walks one journey per milestone from start to finish on one database, through the same functions the app calls:
- M1: the owner gives a staff member one shop; they work there only, and not at all once switched off.
- M2: changing the hold time changes real holds; a closed day can't be booked.
- M3 and M4: an online booking is priced, held, survives a failed payment and is confirmed once by a paid one.
- M5: the customer signs in with a one-time code, cancels in time and is owed everything back.
- M6: bags counted and tagged, handed back two at a time, one goes missing and is found, booking collected, full history.
- Walk-in: booked and paid in cash at the counter; late hours must be paid before the bags go back.
- M7: the refund is recorded once, a failed message is retried, a customer's details are deleted on request.
- M0: everything the journeys made backs up and restores row for row.

I broke two expectations on purpose to check the tests fail when something is wrong; they did.

`test/odd-input.test.mjs` sends nonsense (pick-up before drop-off, negative or 100,000 bags, made-up sizes and shops, a bad phone, a code never sent): each one is refused and nothing is saved.

In the browser, 81 pages (every screen and 40 practice bookings) and 154 odd addresses (very long, empty, script tags, broken characters) loaded without a crash, and no page showed back a script it was sent. A last-resort error page now covers a failure of the page frame itself.

## Restore drill (2026-12-22)

```bash
npm run backup
```

```bash
node scripts/restore-drill.mjs backups/<file>.json 20261217000000_messages --upgrade
```

- Today's live backup restored whole into a throwaway copy, and every later migration (M1 to M7) applied on top with nothing lost.
- The older backup from before the clean start (312 rows) also restored whole.
- **Found and fixed:** the clean-start migration (`20261222010000_one_shop`) deleted every booking whenever it ran. Live's migration history records only 2 migrations, so a tool applying "missing" migrations would have run it again and deleted real bookings. It now does nothing once real use has begun (`test/migrations.test.mjs`).

## Part 2: Pilot checklist, before the first real customer

Each line needs your yes or your own accounts, except the first, which only reads.

### Live database
- [x] Take a fresh backup with `npm run backup`, then run the restore drill on it with `--upgrade` (done 2026-12-22 20:18 UTC: every table came back whole). Repeat on the day of going live.
- [x] Apply migrations M1 to M7 to the live database, in order (done 2026-12-23 after a fresh backup and drill: all 15 applied one by one, then every function, column, rule, trigger and permission on live compared with a copy built from the files. They match; the only difference is two code comments in one older function. After the deploy the booking page failed: Supabase gives new tables no automatic access, so the server could not read the 11 tables added since M1. Fixed with `20261223000000_table_access` (grants only, applied to live the same morning) and a new test that checks the server's table access.)
- [ ] Turn on daily backups (Supabase paid plan) or keep running `npm run backup` daily.

### Accounts and sign-in
- [ ] Turn the owner's two-step sign-in back on: remove `SKIP_TWO_STEP` from `.env.local` (F29).
- [ ] Add a trusted device or passkey, so two-step isn't asked many times a day (F29).
- [ ] Add each staff member with only their own shop.
- [ ] Google sign-in keys (deferred). Apple sign-in keys (F28).

### Money
- [ ] Payment providers switched from sandbox to live keys.
- [ ] One real payment of a small amount, then cancel it and refund it, following the policy.
- [ ] The owner knows that refunds are sent by hand and recorded with a reference (F21, F42).

### Messages
- [ ] WhatsApp leaves test mode; approved message templates for each step.
- [ ] The critical-incident alert to the owner on WhatsApp (F34), once test mode is off.

### Shop and content
- [ ] Business settings checked: hours, prices, hold length, longest stay.
- [ ] Bag size drawings and largest measurements match the shop's real limits.
- [ ] Terms and privacy pages reviewed and taken out of "draft".
- [ ] Remove the demo banner and demo wording.

### People
- [ ] Staff walk through check-in, partial hand-over, missing bag and end-of-day count once.
- [ ] One person tries the booking and the ticket page with VoiceOver or TalkBack on a real phone.
