# Assumptions and decisions

The spec asks me to keep this file. Each line is a working default until the business confirms it. When one is confirmed I change its status and the date.

Status: **Default** (I chose it, safe and changeable) · **Needed** (blocks safe work later) · **Confirmed**.

## Business decisions

| # | Question | My default | Status | Blocks |
|---|---|---|---|---|
| D1 | Real business or showcase? | Real business. Everything is set up as for live use, but runs on test accounts and placeholders (sandbox payments, test WhatsApp number, draft legal pages) until the client approves going live | Confirmed (2026-12-22) | Paid backups, live payments, legal registration |
| D2 | Cancellation | Full refund up to 1 hour before drop-off; within the last hour, refund minus 50 KSh; after drop-off time or no-show, no refund | Confirmed (2026-12-22) | M5 |
| D3 | Late collection and longest stay | 15 minutes free after pick-up time, then the normal hourly price for each started hour, with **no daily cap**. Longest stay 7 days. Reminders 1 hour before pick-up, at pick-up, and each morning after. After 7 days the bag is marked unclaimed and moved to back storage; the owner tries to reach the customer and follows the terms | Confirmed (2026-12-22) | M3, M6 |
| D4 | No-show: when does a booking count as a no-show? | 2 hours after drop-off time with no check-in | Accepted (2026-12-22), changeable | — |
| D5 | Pricing, minimum stay and quick picks | Every started hour is charged, with **no 8-hour daily cap** (removed 2026-12-22). Minimum charge 1 hour. Quick picks: 2 h, 6 h, Until closing, 24 h, Custom | Confirmed (2026-12-22) | M3 |
| D6 | Customer accounts | Optional account. First sign-in with phone number and a WhatsApp code; then the customer may add a password and/or a passkey (fingerprint or face on their phone). Saves name, phone, booking history and which ID type was used; the customer can update or delete it | Confirmed (2026-12-22) | M5 |
| D7 | Partial collection (some bags now, rest later)? | Yes | Accepted (2026-12-22), changeable | M6 |
| D8 | Check-out identity check | The booking QR code. Without the QR, the same ID or passport shown at drop-off (staff check the name and the last 3 characters; the full number is never stored). Account holders can sign in on their phone and show the ticket. Every fallback is logged with a reason | Confirmed (2026-12-22) | M6 |
| D9 | More bags arrive than booked | Staff adds them at the counter if shelves are free, extra price taken first | Accepted (2026-12-22), changeable | M6 |
| D10 | Payment providers for live use | Pesapal (M-Pesa and card online) and Paystack (counter prompts), both sandbox until the business is registered | Accepted (2026-12-22), changeable | Live payments |
| D11 | Accent colour: spec says lime, the current design is Sky blue | Sky blue | Confirmed (2026-12-22) | — |
| D12 | Refunds: through the provider, or sent back by M-Pesa by hand? | Provider refund if supported; otherwise a recorded manual refund with the M-Pesa reference | Accepted (2026-12-22), changeable | M4 |
| D13 | Hold time before payment | 10 minutes | Accepted (2026-12-22), changeable | — |
| D14 | Booking window and lead time | Up to 90 days ahead; same-day allowed from 5 minutes ago; stays of at most 7 days | Accepted (2026-12-22), changeable | — |
| D15 | Holiday hours | None entered; the owner adds them | Accepted (2026-12-22), changeable | — |
| D16 | VAT or other taxes on the price | None until turnover reaches the KRA VAT registration threshold (to confirm with an accountant) | Accepted (2026-12-22), changeable | Live payments |
| D17 | How long to keep personal data | Booking contact details 12 months after collection, money records 7 years, incident photos 12 months after closing | Accepted (2026-12-22), changeable | M7 |
| D18 | Live shelf alerts on the booking page | When a size drops to its last shelf, everyone looking at those hours sees "Only 1 left"; when it is taken they see "Just taken" and the size closes. Staff and owner also get an alert when a size is full | Accepted (2026-12-22), changeable | M3 |

## Facts I take from the spec

| # | Assumption | Status |
|---|---|---|
| F1 | One Wekabag-run shop at launch: Nairobi CBD | Confirmed by the business owner (2026-12-22) |
| F2 | Currency KES, whole shillings | Default |
| F3 | Time zone `Africa/Nairobi` | Default |
| F4 | Shelves: 25 small, 18 medium, 10 large; a small bag may use a bigger shelf at the counter, same price, staff only | Confirmed by the business owner (2026-12-22) |
| F5 | Prices: Small 50, Medium 80, Large 120 KSh an hour, every started hour charged | Default (demo prices; the client sets real ones) |
| F6 | Staff use the web app on phone or tablet, no native app | Default |
| F7 | Only owners approve refunds and overrides | Default |
| F9 | Staff may: take payment, check in, check out, cancel, mark no-show (and undo), give more time, take walk-ins, count cash, at their own shops only. Everything else (refunds, shop settings, prices, shelves, adding shops, the team, message wording) is owners only. The list lives in `public.can()` | Default (M1) |
| F10 | The WhatsApp desk is shared by the whole team, so staff can read any conversation, even about another shop's booking | Default (M1): one small business, one phone number |
| F11 | Owners must use two-step sign-in (authenticator app). A lost phone is reset by clearing `totp_secret` on their row in the Supabase table editor; their next sign-in sets it up again | Default (M1) |
| F12 | Booking rules for the whole business, changed by the owner on Settings → Shop: hold 10 minutes, shortest stay 1 hour, longest stay 7 days (D3), bookings up to 90 days ahead | Default (M2) |
| F13 | Shop statuses: draft, open, temporarily unavailable (takes no new bookings, keeps the ones it has) and closed for good (every booking still to come is listed to sort out). Closing for good is only offered once a shop is paused | Default (M2) |
| F14 | A holiday or special-hours day replaces the weekly hours for that date. Bookings it no longer fits are listed for the owner to call; nothing is cancelled automatically | Default (M2) |
| F15 | No daily cap: every started hour is charged (D5). Late pick-up: 15 minutes free, then every started hour at the normal price | Decided (M3) |
| F16 | A booking can only change status along fixed paths (for example collected can never go back to stored); the database refuses anything else. A new "exception" status is for a person to sort out | Default (M3) |
| F17 | Each booking saves which terms the customer accepted and when. The same booking form sent twice makes one booking | Default (M3) |
| F18 | People on the booking page re-check free shelves every 30 seconds and are told when 1 shelf is left for their times, and when it is taken | Decided (M3) |
| F19 | Refunds are their own records: how the money was sent (M-Pesa, Airtel Money, card, cash or the provider) and its reference, never more than the payment, never edited afterwards. Payment attempts (waiting, failed) still sit beside real payments | Default (M4) |
| F20 | Money that arrives after a hold ended and the shelves were taken puts the booking in "exception" for the owner; once refunded it becomes cancelled | Default (M4) |
| F21 | Refunds through the payment provider are not built yet: I can only test that with a paid sandbox payment, so for now the owner sends money back by hand and records the reference (D12's fallback) | Shortcut (M4) |
| F22 | Customer sign-in codes: 6 digits on WhatsApp, valid 10 minutes, used once, 5 wrong tries end a code, at most 3 codes per phone in 15 minutes plus a limit per visitor. Only a keyed hash of the code is stored | Default (M5) |
| F23 | Customer passwords are optional, at least 10 characters, stored as scrypt hashes; setting or removing one signs out other devices. Password tries are limited per visitor and per phone | Default (M5) |
| F24 | Find my booking needs both the 8-character code and the phone it was booked with; tries are limited per visitor | Default (M5) |
| F25 | While WhatsApp is in test mode, sign-in codes reach only the approved test number; on your Mac they are written to the local server log instead | Shortcut (M5) |
| F26 | Passkeys (fingerprint or face) are not built yet: they need a library and a real phone to test. Password and WhatsApp code work now | Shortcut (M5) |
| F27 | Customers can also continue with Google or Apple; the phone number stays the default and first on the page. A Google or Apple account confirms a phone by WhatsApp code before it shows bookings; if that phone already has an account, the two become one | Decided (2026-12-22) |
| F28 | Apple sign-in needs the Apple Developer Program (99 USD a year), the one paid service in the project, accepted by you. The buttons stay hidden until the keys are in the settings | Decided (2026-12-22) |
| F29 | **To do before going live:** two-step sign-in for the owner is switched off on my Mac while you try the app (`SKIP_TWO_STEP=1`, ignored on the live site). Before launch: turn it back on, and ask less often by remembering a trusted device for 30 days or using a passkey | Shortcut (2026-12-22) |
| F30 | Each bag has its own status (expected, in our care, handed back) and an unchangeable custody history. A tag is unique among bags in a shop's care and never changes once the bag is in; a bag that was ever in our care is never deleted | Default (M6) |
| F31 | At check-in staff type how many bags they counted; it must match the booking. More bags: make a walk-in booking for the extras. Fewer: wait, or the owner changes the booking. Every mismatch is recorded | Default (M6) |
| F32 | Bags can be handed back some at a time. Each hand-over records how the customer was checked (ticket QR or ID) and an optional note; the booking ends with the last bag | Default (M6) |
| F33 | Staff report incidents at their own shops (9 categories, 4 severities); only the owner assigns, resolves or closes, and resolving needs a note. Up to 5 private photos each, shrunk on the phone, checked by their real file type, at most 1 MB, shown only to signed-in staff of that shop | Default (M6) |
| F34 | Critical incidents show as a red count on Incidents and in the owner's Needs-you tile. A WhatsApp alert to the owner waits until WhatsApp leaves test mode | Shortcut (M6) |
| F35 | Staff can find a booking by a bag tag in our care. Each booking shows each bag's history (who, when, how the customer was checked). Staff can note a bag's condition at check-in; a photo goes on an incident | Default (M6) |
| F36 | A shelf frees as soon as its bag is handed back or marked missing. Marking a bag missing opens a critical incident and keeps the booking open until the bag is found and handed back | Default (M6) |
| F37 | The owner may hand bags over without the ticket or ID check, with a written reason of at least 10 characters, recorded in the bag's history | Default (M6) |
| F38 | A "some bags collected" message is offered right after a partial hand-over; after any hand-over the Message customer button is highlighted | Default (M6) |
| F39 | The owner's Admin page holds the problems queue (refunds owed, missing bags, critical incidents, undelivered messages), the message log and customer records. Only the owner sees it | Default (M7) |
| F40 | A failed message can be sent again up to 5 tries in all, by the owner. In the demo only the test number gets real messages | Default (M7) |
| F41 | Deleting a customer on request removes their name, phone, email, messages and account. Bookings and payments stay for the accounts, marked "Deleted customer". Refused while they have an open booking or a refund owed | Default (M7) |
| F42 | The refund workflow is the one built in M4: the owner confirms the money was sent, with method and reference; nothing is paid out from the app | Default (M7) |
| F8 | No partners, white label, multi-country or native apps in Phases 1 and 2 | Confirmed by the spec |

## Technical choices

| # | Choice | Why |
|---|---|---|
| T1 | Keep Next.js, Supabase and Netlify | Already working; the spec says not to rewrite a sound stack |
| T2 | Keep the current folder layout | Moving to `src/features` adds churn and no safety |
| T3 | Business rules in Postgres functions, called only from server code | One locked transaction per rule; pages can't bypass it |
| T4 | Own signed session cookie over Supabase Auth identity | Instant lockout by re-reading the staff row on each request |
| T5 | Money as whole-shilling integers | Exact; KES prices have no cents |
| T6 | Netlify instead of Vercel | Netlify's free plan allows commercial use |
| T7 | PGlite (Postgres in memory, Apache-2.0) as the test database for `npm test` | No Docker or extra account; every migration and the restore drill run on each check |
| T8 | `npm run check:db` uses `.env.test` (a separate test Supabase project), never `.env.local` | Database tests write rows; they must never touch live data |
| T9 | Two-step codes made in the app (RFC 6238, tested against its published examples), secret sealed with AES-256-GCM using the app's key | Supabase Auth's own MFA would need the browser to hold Supabase tokens; this keeps the server-only design |
| T10 | Every staff database function sits behind a guard; the originals are renamed `*_core` and the server can't call them | One place checks permissions and writes the history, and nothing can skip it |
| T11 | Live database updates go one migration at a time through the Supabase connection, after `npm run backup` and the restore drill, then live is compared with a copy built from the files (functions, columns, rules, triggers, function and table permissions). Every new table needs an explicit grant to `service_role`: Supabase gives none automatically | No Supabase CLI here; the comparison catches any copying mistake |
