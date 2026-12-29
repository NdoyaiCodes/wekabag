# Wekabag

**Book a safe place for your bags, pay, drop off, and pick up with a QR code.**

Wekabag is a complete luggage-storage booking system: a website for customers, a dashboard for shop staff and the owner, online payments and WhatsApp messages.

It is a **showcase project by NDOYAI**, built to show that I can design and build a full working system, not only a website.

> **Demo only.** The business, prices, people and bookings are invented. Payments run in test mode, so no real money moves.

## Original work

Everything here is made from scratch for this project, so it can safely go live or be sold as a white label (the same system under another business's name).

- No code, text, designs, images, logos, colours, prices, data or documents from any client's project.
- No private information learned from a client.
- Name, logo, colours, wording and layout are my own.
- Every outside item (code library, font, icon, photo) must have a licence that allows commercial use and resale. I keep a list.
- The name "Wekabag" (Swahili *weka*: put or keep) has **not** been checked against a trademark register. That happens before going live.

## Who it is for

| Person | What they get |
|---|---|
| Tourist | Books on their phone, sees the price straight away, gets a ticket |
| Local commuter | Quick repeat drop-offs, pays with M-Pesa |
| Hotel or partner | A link to share with guests, and commission on their bookings |
| Shop staff | One "Today" screen, check bags in and out by scanning |
| Owner | Sets prices and space, sees revenue |

## What it does

- **Customer:** live price and space left, 10-minute hold while paying, QR ticket, WhatsApp confirmation and reminder, change or cancel from a link.
- **Staff:** secure login, Today screen, QR scan check-in and check-out.
- **Owner:** revenue dashboard, prices, capacity.

The full ranked list is in `docs/03-feature-list.md`.

## Built with (planned)

| Tool | What it does here |
|---|---|
| Next.js + TypeScript | The website and app code (TypeScript is JavaScript with error checking) |
| Supabase | Database (stores bookings), staff login, photo storage |
| Netlify | Hosting (puts the site online) |
| Pesapal sandbox | Test payments: M-Pesa, card. "Pay at location" is also offered |
| WhatsApp Cloud API (test number) | Sends booking messages |
| Resend | Sends email |

The aim is to spend **nothing**: free plans and trials only. Their limits and terms can change, so I check each one before signing up. The stack is explained in `docs/04-architecture.md`.

## How to run it

The first page is live at https://wekabag.netlify.app. Booking holds a space for 10 minutes, then takes a test payment (Pesapal sandbox) or pay at the shop. There is no live payment mode.

The public marketing site will be designed in Framer and link to this app (`/book`, later `/staff`).

You need Node 24 (the project's `.nvmrc` file says so). In a terminal, inside the project folder:

```bash
nvm use
npm install
npm run start
```

Run `npm run build` once before `npm run start`, then open http://localhost:3000.

- **Keys:** they live in `.env.local`, which is never uploaded. The app needs `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `LINK_SIGNING_KEY`, `PESAPAL_CONSUMER_KEY`, `PESAPAL_CONSUMER_SECRET` and `PESAPAL_IPN_ID`; the same six go into Netlify. `PAYSTACK_SECRET_KEY` (a `sk_test_` key) is optional: without it, M-Pesa and Airtel prompts at the counter stay switched off. The Messages page needs `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_APP_SECRET`, `WHATSAPP_TEST_TO` (the only number that is ever really messaged) and `WHATSAPP_VERIFY_TOKEN` (a long random text you make up and also paste into Meta); without them chats can still be shown but nothing is sent or received. On your own computer also set `SITE_URL=http://localhost:3000`. Pull-request deploy previews temporarily allow anonymous owner-level dashboard access for demo data; production continues to require staff sign-in.
- **Test the rules on their own:** `npm test`
- **Add a staff member:** create the login in Supabase (Authentication, Users), then run `npm run add-staff -- staff "Name" email@example.com`. The staff pages are at `/staff`.
- **Database:** paste `supabase/migrations/` files, in order, into Supabase's SQL Editor and click Run.
- **Check the database is closed to visitors:** `npm run check:db`

## Folder map

Now:

```
Luggage Drop/        ← project folder (old working name)
├── README.md          ← you are here
├── app/               ← the website
├── lib/               ← rules and server helpers
├── netlify/           ← timed re-check of waiting payments
├── proxy.ts           ← security policy for every page
├── supabase/          ← database setup
├── scripts/           ← checks
└── docs/              ← planning documents
```

The planning documents:

| File | What is inside |
|---|---|
| `docs/01-product-requirements.md` | Goals, users, what is in and out, risks |
| `docs/02-user-journeys.md` | Step by step, what each person does, including when things go wrong |
| `docs/03-feature-list.md` | Every feature, ranked, with "how I know it works" |
| `docs/04-architecture.md` | How the parts fit together, data, security |
| `docs/05-design-system.md` | Name, colours, type, components, tone, languages |
| `docs/06-build-plan.md` | Build order, tests, demo script, account checklist |

## Status

**Stage: building** (last updated 16 December 2026)

| Item | State |
|---|---|
| README | Approved |
| 01 Product requirements | Approved |
| 02 User journeys | Approved |
| 03 Feature list | Approved |
| 04 Architecture | Approved |
| 05 Design system | Approved |
| 06 Build plan | Approved |
| Account setup | Done (WhatsApp delivery parked) |
| Building | M4 (staff counter and dashboard) live: https://wekabag.netlify.app |

## Demo data

`supabase/demo/last-60-days.sql` fills every shop with 60 days of made-up bookings, payments and messages, plus the next 7 days. Run it in the demo database's SQL Editor to refresh the sample. `supabase/demo/remove.sql` clears it and must be run before taking real customers.
