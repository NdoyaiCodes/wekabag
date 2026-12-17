# 04. Architecture

How the parts of Wekabag fit together. You do not need to understand every line to approve it: the **choices** are in sections 1 and 2.

## 1. The big picture

```mermaid
flowchart LR
    C[Customer phone] --> A[Wekabag app on Netlify]
    S[Staff and owner] --> A
    A --> D[(Supabase: database, login, photos)]
    A <--> P[Pesapal test payments]
    A <--> W[WhatsApp test number]
    A --> E[Resend email]
    D -- timer --> A
```

The browser never writes to the database or talks to payment and message services with secret keys. The **server** (the part of the app that runs on the host, not on the visitor's phone) does that.

## 2. Stack

| Need | Choice | Why |
|---|---|---|
| Website and server | Next.js + TypeScript | One project for customer site, staff pages and server code |
| Database, login, photos | Supabase | Database with strong access rules built in |
| Hosting | **Netlify** (changed from Vercel) | Its free plan allows commercial use |
| Timed jobs | Supabase Cron | Runs every few minutes for reminders and clean-up (free plan support to check) |
| Payments | Pesapal sandbox | M-Pesa and card in test mode |
| Counter prompts | Paystack test mode | Sends an M-Pesa or Airtel Money prompt to the customer's phone |
| Messages | WhatsApp Cloud API, Resend | WhatsApp first, email as backup |

**Why the change:** [Vercel's terms](https://vercel.com/legal/terms) limit its free plan to "personal or non-commercial use", and a portfolio meant to win clients is arguably commercial. [Netlify says](https://www.netlify.com/blog/introducing-netlify-free-plan/) its free plan has no such restriction. The site stops for the month if it goes over the free limits.

**Region:** Netlify's free plan runs server code in Ohio and does not let us move it ([docs](https://docs.netlify.com/build/functions/configuration/)), so the database goes in an East US region to stay close.


### Free plan limits (searched 16 December 2026, re-check at sign-up)

| Service | Limit that affects us |
|---|---|
| Supabase | Pauses after about a week of low activity; **no automatic backups** ([pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [pricing](https://supabase.com/pricing)) |
| WhatsApp test number | Sends to **5 verified numbers** at most ([Meta guide](https://developers.facebook.com/docs/whatsapp/cloud-api/get-started/)) |
| Resend | Without your own domain, sends **only to your own email** ([docs](https://resend.com/docs/add-a-domain)) |
| Pesapal | Sandbox keys, M-Pesa test behaviour and refunds: **to check** |

So a prospect will usually **not** receive WhatsApp or email. The message preview screen (F13) covers this.

## 3. Data model

A **table** is like a spreadsheet tab; lines below show how tables connect.

```mermaid
erDiagram
    locations ||--o{ bag_sizes : offers
    locations ||--o{ bookings : receives
    bookings ||--|{ booking_bags : contains
    bookings ||--o{ payments : has
    bookings ||--o{ messages : sends
    bookings ||--o{ events : records
    partners |o--o{ bookings : referred
    promo_codes |o--o{ bookings : discounts
    staff ||--o{ events : performs
```

| Table | Holds |
|---|---|
| `locations` | Shop name, total space, hours, closed days, daily goal, brand (logo, colours). One row per shop |
| `message_templates` | The customer messages the owner wrote: step, name, text, and whether it is the one in use. Shared by all shops |
| `bag_sizes` | Name, price per hour, space used (small 1, medium 1, large 2) |
| `bookings` | Code, name, phone, email, language, times, status, **price at time of booking**, hold expiry, link version, consent |
| `booking_bags` | One row per bag: size, tag number, slot, photo, condition note |
| `payments` | Amount (negative for refunds), method, status, Pesapal reference (unique), who recorded it |
| `messages` | Channel, type, text, status, attempts. Chats also keep the phone number, direction and when staff read them |
| `events` | Who did what and when. Rows are added, never edited |
| `staff` | Login link, name, role (staff or owner), whether they are locked out, when they last signed out everywhere |
| `partners`, `promo_codes` | Tier 2 |

Money is stored in whole shillings (no decimals). Times are stored in one universal clock (UTC) and shown in East Africa Time.

## 4. Booking and capacity rules

**Price**
- Hours = time between drop-off and pick-up, rounded up, at least 1.
- Total = price per hour × hours, for each bag. In any 24 hours no more than the daily maximum is charged (8 hours by default; the owner sets it per shop). A booking keeps the maximum it was made with.
- Late: more than 1 hour after the booked pick-up adds every started hour since the pick-up time.
- Moving the pick-up later, by customer or staff, charges the difference and is refused if the shop is full or closed then.
- The server calculates every price. A price sent by the browser is ignored.

**Space**
- A booking takes space if it is: held and not expired; confirmed; or stored (until actually collected, even if late).
- A "pay at location" booking stops taking space 2 hours after a missed drop-off.
- A new booking is accepted only if the **busiest moment** during its time, plus its own bags, fits the total.
- The check and the hold happen as **one step inside the database**, one booking at a time per shop. This is what stops two people getting the last space.
- Expired holds are simply ignored, so no timer is needed to free them.

**Statuses:** Held → Confirmed → Stored → Collected, or Expired, Cancelled, NoShow. Only the moves shown in `02-user-journeys.md` are allowed.

## 5. Payment flow

```mermaid
sequenceDiagram
    participant C as Customer
    participant A as App server
    participant P as Pesapal
    C->>A: Continue to payment
    A->>A: Hold space for 10 minutes
    A->>P: Create order
    P-->>C: Test payment page
    C->>P: Pays
    P->>A: Notice that something happened
    A->>P: What is the real status?
    P-->>A: Paid, amount
    A->>A: Confirm booking, create ticket
    A-->>C: Ticket and message
```

- The notice and the customer's return page are **never trusted**. The server always asks Pesapal, and checks amount and currency.
- The same payment reported twice is saved once.
- A timed job re-checks payments still pending.
- Paid after the hold expired: confirm if space remains, otherwise refund or mark "refund due".
- At the counter, staff choose M-Pesa, Airtel Money, card or cash. The database sets the amount and refuses a second prompt within 3 minutes. If a customer pays twice, the second payment is listed as a refund.
- Paystack notices must carry a valid signature, and the result is still checked with Paystack. Live Paystack keys are refused.
- Cancelling before drop-off puts everything paid on the refund list. Only the owner can mark a refund as sent, and that records it; it moves no money. **The half refund for late cancelling in `02-user-journeys.md` is not built: today it is a full refund until drop-off.**
- Staff can count the cash in the till. Only the owner sees what it should have been.
- Card details are entered on Pesapal's page and never touch Wekabag.
- There is **no live payment mode**. The setting is either `sandbox` or `pretend` (a fake button, used if the sandbox is unavailable).

## 6. WhatsApp and email flow

1. Something happens (booked, reminder due, bags received, changed).
2. A row is written to `messages`.
3. The server sends it with a pre-written **template** (wording Meta approves in advance).
4. Success or failure is saved. Failures are retried a few times, then email is tried and staff see a warning.
5. Delivery updates from Meta are accepted only if their digital signature is valid.

- Messages go only to people who agreed on the booking form or at the counter, or who wrote first.
- **Chats:** customer messages arrive at `/api/whatsapp/webhook` and show on the Messages page. The address ignores anything without Meta's valid signature, and repeats are stored once.
- Staff can reply freely for 24 hours after the customer's last message. After that WhatsApp allows only approved templates, so the page opens staff's own WhatsApp with the message filled in.
- "Message customer" opens the chat with the message for that customer's step ready: booked, drop-off, checked in, pick-up, late or collected. Staff can pick another one or change the words before sending. Walk-ins are asked at the counter if they agree to messages.
- The owner writes these in Settings, Messages: up to 8 for each step, one in use. Words in {brackets} are filled in for each booking, and a line whose detail is missing is left out. The server refuses a word it does not know.
- Phone numbers never appear in page addresses or logs.
- In demo mode, only the one test number in `WHATSAPP_TEST_TO` is ever messaged. Replies to anyone else are saved and marked "Not sent (demo)".
- Reminders: the timed job finds bookings due soon with no reminder yet, so each is sent once.

## 7. Security and data protection

| Risk | Protection |
|---|---|
| Customer sees someone else's booking | Visitors have no direct database access (rules called **row level security**). Private links carry a long signature the server can verify and cancel |
| Someone opens staff pages | Login required, checked on the server for every action; owner-only actions checked separately |
| Stolen or forgotten staff login | "Sign out everywhere" and a password change end every older login. The owner can lock a person out at once. New staff are added outside the dashboard, so a stolen login cannot create another |
| Wrong bag handed over | A tag cannot be used twice in one shop while the bag is stored |
| Guessing codes, spam bookings | Limits on how often one visitor can try; typed booking codes work only for logged-in staff |
| Fake payment or message notices | Status re-checked with Pesapal; Meta signature verified |
| Bad input | Every form is checked again on the server |
| Secret keys leak | Kept out of the code; scanned before publishing |
| Data lost | Weekly export to a private place, because the free plan has none; restore tested once. Customer data must never go into the code repository |
| Owner account stolen | Strong password; two-step login before any real client use |

**Data protection**
- Collect only name, phone, optional email and booking details.
- Show a short privacy notice and a "demo, please use made-up details" banner.
- Demo data is wiped on reset. For a real client: delete personal details after 12 months and bag photos after 30 days (to confirm against local law).
- Error logs never include phone numbers or private links.

## 8. Environments

An **environment** is a separate copy of the system.

| Environment | Use | Database | Messages and payments |
|---|---|---|---|
| Local | Building on your computer | Development project | Pretend |
| Preview | Checking a change before it goes live | Development project | Pretend or sandbox |
| Live demo | What prospects see | Demo project | Sandbox, approved numbers only |

This needs two Supabase projects (free allowance to check).

## 9. Secrets

A **secret** is a private key that lets the app act on your behalf.

| Secret | Used for |
|---|---|
| Supabase service key | Server access to the database |
| Pesapal consumer key and secret | Test payments |
| Paystack test secret key | Counter phone prompts |
| WhatsApp access token and app secret | Sending and verifying messages |
| Resend API key | Email |
| Link signing key | Private booking links |
| Timer key | Proves a timed job is really ours |

- On your computer: in a file called `.env.local`, which is excluded from the shared code.
- Online: in Netlify's environment settings.
- The only values allowed in the browser are the Supabase address and public key, which are safe because of the access rules.
- **Never paste a secret into a chat.** You will type them into the settings yourself.
- If one leaks, replace it at the provider straight away.

## 10. How I will check the risky parts

Automated tests for: price calculation, capacity (including two people booking at once), refund amounts, repeated payment notices, and staff-page access.
