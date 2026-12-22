# Assumptions and decisions

The spec asks me to keep this file. Each line is a working default until the business confirms it. When one is confirmed I change its status and the date.

Status: **Default** (I chose it, safe and changeable) · **Needed** (blocks safe work later) · **Confirmed**.

## Business decisions

| # | Question | My default | Status | Blocks |
|---|---|---|---|---|
| D1 | Is Wekabag a real business going live, or a showcase that must work like one? | Showcase that is built to go live. Test payments only | Needed | Paid backups, live payments, legal registration |
| D2 | Cancellation: free until when, and what fee after? | Free until drop-off time; after that no refund | Needed | M5 |
| D3 | Late collection: grace period, fee, maximum storage | 1 hour grace, then normal hourly price for extra time; 30 days maximum, then the unclaimed process | Needed | M3, M6 |
| D4 | No-show: when does a booking count as a no-show? | 2 hours after drop-off time with no check-in | Default | — |
| D5 | Minimum duration and quick picks | Charge at least 1 hour. Quick picks: 2 h, 6 h, Full day (daily cap, 8 h charge), 24 h, Custom | Default | M3 |
| D6 | Customer accounts with passwords? | No. Guest checkout plus "Find my booking" code by WhatsApp | Default | M5 |
| D7 | Partial collection (some bags now, rest later)? | Yes | Default | M6 |
| D8 | Check-out identity check | Booking QR or code, plus the last 3 digits of the booking phone. Lost code: ID name matches booking and staff writes the reason | Needed | M6 |
| D9 | More bags arrive than booked | Staff adds them at the counter if shelves are free, extra price taken first | Default | M6 |
| D10 | Payment providers for live use | Pesapal (M-Pesa and card online) and Paystack (counter prompts), both sandbox until the business is registered | Needed | Live payments |
| D11 | Accent colour: spec says lime, the current design is Sky blue (chosen 2026-12) | Keep Sky blue | Needed | — |
| D12 | Refunds: through the provider, or sent back by M-Pesa by hand? | Provider refund if supported; otherwise a recorded manual refund with the M-Pesa reference | Needed | M4 |
| D13 | Hold time before payment | 10 minutes | Default | — |
| D14 | Booking window and lead time | Up to 90 days ahead; same-day allowed from 5 minutes ago | Default | — |
| D15 | Holiday hours | None entered; the owner adds them | Default | — |
| D16 | VAT or other taxes on the price | None; prices include everything | Needed | Live payments |
| D17 | How long to keep personal data | Booking contact details 12 months after collection, money records 7 years, incident photos 12 months after closing | Needed | M7 |

## Facts I take from the spec

| # | Assumption | Status |
|---|---|---|
| F1 | One Wekabag-run shop at launch: Nairobi CBD | Confirmed by the business owner (2026-12-22) |
| F2 | Currency KES, whole shillings | Default |
| F3 | Time zone `Africa/Nairobi` | Default |
| F4 | Shelves: 25 small, 18 medium, 10 large; a small bag may use a bigger shelf at the counter, same price, staff only | Confirmed by the business owner (2026-12-22) |
| F5 | Prices: Small 50, Medium 80, Large 120 KSh an hour, charged at most 8 hours a day | Default (demo prices) |
| F6 | Staff use the web app on phone or tablet, no native app | Default |
| F7 | Only owners approve refunds and overrides | Default |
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
