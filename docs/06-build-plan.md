# 06. Build plan

The order of work, how each step is checked, and what you need to set up. Feature numbers (F01 and so on) are from `03-feature-list.md`.

## 1. How we work

- One **milestone** (a chunk of work with a clear result) at a time.
- At the end of each, you try it yourself using short steps I give you.
- The next one starts after you say it works.
- **Definition of done** (every milestone): its features pass their "Done when" tests, automated tests pass, it works on a real phone, no secrets are in the code, the README is updated, and the work is saved in Git (a tool that keeps the history of every change).

## 2. Milestones

### Security rules (every milestone)

Security comes before speed or convenience.

- A new table is closed to visitors until a rule opens it, and a test proves it stays closed.
- The server checks who is asking, and checks every input, on every action.
- Secrets stay out of the code, GitHub, the browser, logs and chat.
- Code packages are few, well known, version-locked and checked for known flaws.
- A security review runs before each release; an open serious finding blocks it.
- Two-step login on every service account (GitHub, Supabase, Netlify, Meta, Resend).
- The AI database connection is for the development project only, never the demo or a client's.

No system is ever perfectly secure; these rules lower the risk.

### Tier 1: the working system

| # | Milestone | Features | Extra check for "done" |
|---|---|---|---|
| M0 | Accounts and tools | none | Every item in section 5 is ticked; one test message and one test payment page open |
| M1 | Foundations: project, database, design system, demo data, first deploy | none | A blank branded page is live; visitors cannot read the database |
| M2 | Booking | F01, F02 | Two people trying for the last space: only one gets it |
| M3 | Payments | F03 | Success, failure, repeated notice and late payment all behave correctly |
| M4 | Ticket and staff counter | F04, F05, F11, F12 | A full drop-off and pick-up done on a phone camera |
| M5 | Messages | F06, F13 | Confirmation and reminder arrive on your own phone |
| M6 | Owner and changes | F07, F08, F10 | Dashboard totals match payments after a booking, change and cancel |
| M7 | Safety and release | F09, all of Tier 1 | Security tests pass, backup restored once, demo script runs without a fix |

**M7 is the first point where Wekabag can be shown to a prospect.**

### Later

| # | Milestone | Features |
|---|---|---|
| M8 | Demo ready: self-resetting data, guided tour | F22, F24 |
| M9 | Counter and bags: quick walk-in, shelves, tracking, tags | F16, F17, F18, F26 |
| M10 | Customer extras: Swahili, size guide and map, calendar | F14, F21, F25 |
| M11 | Selling tools: demand prices, partners, promo codes, white label | F15, F19, F20, F23 |
| M12 | Tier 3, chosen one by one | F27 to F38 |

Tier 4 gets its own plan if ever needed.

**WhatsApp status (16 December 2026):** the keys work and Meta accepts messages, but none are delivered. Meta reports sending as blocked: payment method error (141006), business not verified (141010) and business profile incomplete (131000). Revisit at M5; until then the message preview screen (F13) stands in.

**Finished early (17 December 2026):** change pick-up time, cancel, no-shows, refund list, daily maximum, cash count, shared read marks and the wrong-shop warning (parts of F08, F10 and F30). What each person needs next is in `07-features-and-journeys.md`.

**Messages page (17 December 2026):** staff can read and answer WhatsApp chats in the dashboard. The owner writes the messages for each step in Settings. Automatic confirmations, reminders and the email backup are still to build in M5.

## 3. Test plan

| Kind | What | When |
|---|---|---|
| Automated | Price, hours and late fees; capacity and two bookings at once; refunds; repeated payment notices; staff and owner access; private link signature | Every change |
| Whole journey | Book → pay → check in → check out, run by a script in a browser | Before each release |
| By hand, on phones | Every journey and failure path in `02-user-journeys.md`; camera scanning; small screen | End of each milestone |
| Security | Try to read another booking, open staff pages logged out, fake a payment notice, flood the booking form | M7, then each release |
| Accessibility | Keyboard only, screen reader, large text, contrast | M7 |
| Backup | Restore an export into an empty project | M7 |

A release is blocked by any failing test, any money mismatch or any way to see another person's data.

## 4. Demo script (about 5 minutes)

**Before the meeting:** open the site (this also checks the database has not paused), reset the demo data, confirm your phone is on the approved WhatsApp list, and charge it.

1. **The problem (30s):** "Small shops track bags on paper."
2. **Customer (90s):** on a phone, book two bags, show the live price and timer, pay in test mode.
3. **Ticket (30s):** show the QR code and the WhatsApp message (or the preview screen).
4. **Staff (90s):** open Today on a second device, scan, check in, then check out.
5. **Owner (45s):** show the money on the dashboard and change a price.
6. **Trust (15s):** show that the staff page will not open logged out.
7. **Close:** "This is running on test payments. What would yours need?"

**If something fails:** have a two-minute screen recording ready.

## 5. Account setup checklist

**Only you** can create accounts, accept terms, verify your phone or email, and type passwords. I can explain each screen and do the technical settings with your permission. Choose free plans and do not add a payment card unless you decide to.

| # | Account | Only you | I can then | Watch for |
|---|---|---|---|---|
| 1 | Email for the project | Create it (or choose one) | | Use it for everything below |
| 2 | GitHub (stores the code) | Sign up, turn on two-step login | Set up the repository and secret scanning | Keep it private at first |
| 3 | Supabase (database) | Sign up, create development and demo projects, save the database passwords | Create tables and rules | Two free projects (to check); pausing |
| 4 | Netlify (hosting) | Sign up, connect GitHub | Configure builds | Free usage limits |
| 5 | Pesapal sandbox | Get the test keys (sign up if asked) | Connect payments | Test keys only, never live |
| 6 | Meta for Developers (WhatsApp) | Sign up, create the app, verify up to 5 recipient numbers | Write message templates, connect | Template approval; how long the access key lasts (to check) |
| 7 | Resend (email) | Sign up, create a key | Connect email | Only reaches your address without a domain |
| 8 | Domain (optional) | Decide and pay | Connect it | The only likely cost; check the trademark first |

**On your computer** (in M0, with your permission): Node.js (runs the app), Git, and a code editor.

**Secrets:** type keys straight into `.env.local` or the service's settings. Never paste them into a chat.

## 6. Ready to build checklist

- [x] README approved
- [x] Product requirements approved
- [x] User journeys approved
- [x] Feature list approved
- [x] Architecture approved
- [x] Design system approved
- [x] Build plan approved
- [ ] Old work agreement read for non-compete, confidentiality and ownership clauses
- [ ] "Wekabag" searched on the trademark register and as a web address (required before going live; wise before the logo)
- [ ] Time set aside to create the accounts in section 5
- [ ] You have said "start building"
