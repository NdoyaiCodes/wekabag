# 01. Product requirements

This document says **what** Wekabag must do and **why**. How it is built comes later, in `04-architecture.md`.

## 1. Vision

A traveller can leave their bags somewhere safe in under two minutes of booking, and the shop can run its whole day from one screen.

**The problem:** people with bags and time to spare need somewhere trustworthy to leave them. Small shops often manage this with paper, phone calls and memory, which leads to lost tags, double-booked space and unclear money.

**Why I am building it:** to show prospective clients that I can design and build a complete system: booking, payments, messages, staff tools and reporting.

## 2. Goals and how I measure success

These are targets for the demo. They are checked by testing, not yet achieved.

| Goal | Success measure |
|---|---|
| Booking is quick | A first-time user books on a phone in under 2 minutes, without help |
| Price and space are honest | The price shown is the price charged; the shop can never be overbooked |
| Counter work is fast | A scan check-in or check-out takes under 15 seconds |
| Money is clear | Dashboard totals match the list of payments exactly |
| Customers stay informed | Confirmation message arrives within 1 minute of booking |
| It is safe | Customers cannot see each other's bookings; staff pages need a login |
| It sells my work | A prospect can try the whole flow in 5 minutes using demo mode |

## 3. Users

The people below are invented examples (called **personas**) to design for.

| Persona | Situation | Needs | Frustrations |
|---|---|---|---|
| **Lena, tourist** | Checked out at 10am, flight at 11pm | Price in advance, card payment, clear directions | Unclear fees, language, trusting a stranger with bags |
| **Brian, local commuter** | In town for meetings with a heavy bag | Repeat booking in seconds, M-Pesa | Filling the same form again |
| **Amani, hotel receptionist** (partner) | Guests ask to leave bags after check-out | A link or QR code to hand over, commission tracked | Chasing payments by hand |
| **Joy, shop staff** | Busy counter, queue forming | See who is due, scan, find the right shelf | Typing, searching paper, arguments about time or damage |
| **Daniel, owner** | Not always in the shop | Set prices and space, see today's money | Not knowing what was taken or what is still stored |

## 4. Scope

**Scope** means what is included. Features are ranked in tiers: Tier 1 is built first and must work before anything else starts.

### In

| Tier | Meaning | Includes |
|---|---|---|
| 1 | Must have | Booking with live price, space left and 10-minute hold; test payments (M-Pesa, card, pay at location); staff login and Today screen; QR ticket and scanning; WhatsApp confirmation and reminder; revenue dashboard; change or cancel from a link with refund rules; basic security and backups |
| 2 | Premium | English and Swahili; prices that change with demand; quick walk-in booking; shelf slots; live bag tracking; partner links; promo codes; bag size guide and map; demo mode; white label |
| 3 | Nice to have | Bag photos, extras, staff roles, overdue charges, review requests, pick-up by someone else, reminders for unfinished bookings, activity log, daily summary, arrival time button |
| 4 | Later | Several shops, corporate accounts and invoices, AI assistant, offline mode, price suggestions, loyalty, pricing plans, status page, claims, two-step login |

Details and tests for each are in `03-feature-list.md`. **Tier 4 is not promised.**

### Out

- Real money or live payments.
- A native phone app (from an app store). The website works on phones.
- Delivering or collecting bags.
- Selling real insurance.
- Accounting, tax or payroll software.
- Smart lockers or other hardware.

## 5. Assumptions

Things I am treating as true. If one is wrong, the plan changes.

- There is one demo shop, in an East African city, with invented name details, prices and staff.
- Prices are in Kenyan shillings (KES). Times are East Africa Time.
- Customers have a phone with a browser. Most have WhatsApp; email is the backup.
- Customers book without creating an account. Their private booking link is how they manage it.
- Staff have a phone or tablet with a camera for scanning.
- The shop is online (offline mode is Tier 4).

## 6. Constraints

Limits I must work within.

- **Free only:** every service runs on a free plan, trial or test mode.
- **Solo:** one designer, about 4 to 5 hours a day, no coding experience. Each step must be explained and testable by me.
- **Original:** everything is made from scratch (see "Original work" in the README).
- **Demo data only:** no real customer information, ever, while this is a demo.
- **Mobile first:** designed for the phone screen before the desktop.

## 7. Risks

"To check" means I have not confirmed it with the provider yet.

| Risk | Effect | What I will do |
|---|---|---|
| Vercel's free plan is for non-commercial use only | Cannot be used for a portfolio that wins clients | Host on Netlify instead (see architecture) |
| Free database may pause when unused (to check) | A prospect opens a broken demo | Check before every demo; automate a wake-up if the terms allow |
| WhatsApp test number only reaches a few approved numbers (to check) | Prospects may not receive messages | Show a message preview on screen and send email too |
| WhatsApp message wording may need Meta's approval (to check) | Delayed messages | Write the messages early |
| Pesapal test access or behaviour differs from expectation (to check) | Payment step stalls | Sign up early; build a "pretend payment" switch for demos |
| Email may only reach my own address without a domain (to check) | Prospects get no email | Decide on buying a domain (the one possible cost) |
| Too much to build | Nothing gets finished | Finish and test Tier 1 before starting Tier 2 |
| A security mistake | Damages the trust the project is meant to earn | Security tests are part of "done" for every milestone |
| "Wekabag" may already be registered | Forced rename | Check the trademark register and web address before going live |
| An earlier work agreement restricts similar products | Legal dispute | I review my contracts and get legal advice if unsure, before going live |

## 8. Before this could serve a real shop

The demo does not need these, but a real client would: live payment accounts, an approved WhatsApp business number, paid hosting, a privacy notice and terms, registration and duties under the data protection law where it trades (in Kenya, the Data Protection Act 2019), and legal wording for lost or damaged bags.

## 9. Open questions

None block the next document. Defaults I will use unless you change them:

| Question | Default |
|---|---|
| Which city is the demo shop in? | Nairobi |
| How is storage priced? | Per bag per hour, by bag size |
| Buy a domain? | Decide at the build plan stage |
