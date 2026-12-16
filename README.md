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

**There is nothing to run yet.** Planning is finished. No code has been written and no accounts have been created.

When building starts, this section will explain in plain steps:

1. What to install on your computer.
2. Where to put your secret keys (private passwords the app uses to talk to other services). They are never saved in the shared code.
3. How to start the app and open it in your browser.
4. How to load and reset the demo data.

## Folder map

Now:

```
Luggage Drop/        ← project folder (old working name)
├── README.md          ← you are here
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

Code folders will be added to this map when building starts.

## Status

**Stage: planning complete** (last updated 16 December 2026)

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
| Building | Not started |
