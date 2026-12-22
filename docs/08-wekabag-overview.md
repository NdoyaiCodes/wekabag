# 08. Wekabag: what it is and who it serves

Wekabag is a complete luggage-storage booking system that I designed and built as a solo designer. It connects three people who never sit in the same room: the **traveller** who wants to leave their bags, the **staff member** at the counter who looks after them, and the **owner (admin)** who runs the shops and the money. All three work from one system and one shared record of every booking, so everyone sees the same truth at the same moment.

Everything in this demo is invented: the shops, the customers, the bookings and the payments. Payments run in test mode and messages only go to my own test number.

---

## The mission

**Let a traveller drop their bags in under a minute, and let the business run every shop without paper, guesswork or lost money.**

Luggage storage looks simple, but it is full of small risks:

- A traveller worries their bags are not safe, or that they will be charged more than they expected.
- A staff member with a queue worries about handing the wrong bag to the wrong person, or forgetting who still owes money.
- An owner worries the cash does not add up, a shop is full or quiet, or something went wrong while they were away.

Wekabag answers each of these worries before the person has to ask. The customer always sees the price. The staff member always sees what to do next. The owner always sees the money and every shop at a glance.

---

## How the three sides fit together

1. **The client books** on the website: they choose a city, a shop, their bags and their times, and get a ticket with a QR code.
2. **Staff see the booking straight away.** A pop-up and a dot on the bell announce every new online booking, whichever shop it is for. When the traveller arrives, staff scan the ticket, take payment if needed, tag the bags and check them in.
3. **The admin sees the result.** Takings, how full each shop is, late pick-ups, refunds and the end-of-day cash count all update by themselves.

One booking moves through clear stages that everyone can see: **booked → in storage → collected**, with side paths for **cancelled**, **did not arrive** and **refund to make**.

A switcher in the header (Client / Staff / Admin) lets the owner see each side exactly as that person would. Staff view only ever takes rights away, never adds them.

---

## 1. The client side (travellers)

**Who it is for:** tourists between hotel check-out and a flight, day-trippers, business travellers, anyone with bags and a few free hours in Nairobi, Mombasa, Kisumu or Eldoret.

**Their one question:** *"Are my bags safe, and what will this cost me?"*

### What they can do

| Feature | What it means for them |
|---|---|
| **Choose a city and shop** | Cards for each city, with a photo and the number of shops |
| **Pick bags and times** | Small, medium or large bags, with drop-off and pick-up times |
| **See the price before paying** | Charged by the hour, every started hour counts, never more than the daily maximum. The total stays in view the whole time |
| **Live space check** | They can only book if the shop has room for those bag sizes at those times |
| **Pay online or at the shop** | M-Pesa, Airtel Money, card, or cash at the counter. The space is held for 10 minutes while they pay |
| **A ticket that does everything** | QR code, booking code, shop address, directions from a well-known landmark, opening hours |
| **Change of plans** | Add more time or cancel free of charge before drop-off, straight from the ticket |
| **Late pick-up made fair** | If they are late, the extra charge is shown as it grows and can be paid before they arrive |

### Why it is efficient for them

- **Under a minute to book**, no account or password needed.
- **No surprises:** the price is clear from the first screen, and a daily maximum caps long stays.
- **Everything in one link:** the ticket holds the code, directions and changes, so they never need to call.
- **Their personal details stay private:** links are signed and cannot be guessed, and names and numbers never appear in web addresses.

---

## 2. The staff side (the counter)

**Who it is for:** the person at the shop counter, often busy, sometimes with a queue, sometimes on a phone or tablet.

**Their one question:** *"What do I do next, and how do I avoid a mistake?"*

### What they can do

| Feature | What it means for them |
|---|---|
| **Today screen** | Welcome, free spaces, next arrival, overdue count, weather, and the **next customer** with one big button (Check In, Take Payment or Hand Over) |
| **New booking alerts** | A pop-up within 30 seconds of any online booking, plus a dot on the bell until they look |
| **Scan or type a ticket** | Opens the booking at once, and warns if the customer came to the wrong shop |
| **Walk-in** | Books a customer at the counter on the spot |
| **Check in with tags** | Each bag gets its own tag number, and a tag can never be used twice in the same shop |
| **Take payment** | Sends an M-Pesa or Airtel prompt to the customer's phone, or records cash. Two staff can never charge the same booking at once |
| **Hand over** | Marks bags as collected once paid, with any late charge worked out automatically |
| **Bookings list and search** | Find anyone by code, phone number or name, across every shop |
| **Alerts** | New online bookings, overdue pick-ups (mark as read, shared with the whole team), arrivals in the next hour, customers who did not arrive |
| **WhatsApp chats** | Reply to customers using ready-made messages written by the owner, only to people who agreed to be messaged |
| **Shelf map and bag sizes** | See what still fits and where |
| **Day plan and live activity** | The whole day in order, and a live feed of what the team just did |

### Why it is efficient for them

- **No thinking about what is next:** the Today screen always points at the next job.
- **Mistakes are hard to make:** wrong-shop warnings, unique tags, payment checks before check-in, and one charge at a time.
- **The team works as one:** when one person marks a late pick-up as read, everyone sees it, so nobody calls the same customer twice.
- **Fast on any device:** the desktop fits on one screen without scrolling. Phones get a bottom bar with Today, Bookings, Walk-in, Scan and Messages.
- **Staff only see what they need:** money totals, settings and the team list are hidden from them.

---

## 3. The admin side (the owner)

**Who it is for:** the business owner who runs several shops in several cities and cannot stand behind every counter.

**Their one question:** *"Is the money right, and is every shop fine without me?"*

The admin uses the same dashboard as staff, with extra parts only the owner can see or change.

### What they can do

| Feature | What it means for them |
|---|---|
| **Everything staff can do** | They can step in at any counter |
| **Today's takings and daily goal** | Money received today against a target, as a gauge |
| **Reports** | Takings and arrivals by period with the change from the period before, how people paid, bags by size, spaces booked for the next 7 days, and a spreadsheet export in Nairobi time |
| **Every shop at a glance** | Switch between cities and shops, see free spaces and how busy each one will be |
| **Shop settings** | Opening hours, closed days, prices per bag size, daily goal. Bookings already made keep their price |
| **Message templates** | Write and choose the WhatsApp messages for each step of the customer's journey |
| **Team** | Add staff, rename them, lock someone out while keeping their history, and sign anyone out everywhere |
| **Refunds** | A list of everyone still owed money, marked off once refunded |
| **End of day** | Count the cash and compare it with what the system expected |
| **View as Client / Staff / Admin** | Check exactly what each person sees |

### Why it is efficient for them

- **Nothing is hidden:** every payment, refund and action is recorded with who did it and when.
- **Cash that adds up:** the end-of-day count compares real cash with expected cash, shop by shop.
- **Decisions from data:** reports show takings, how people pay and how full the coming week is, so staffing and prices can follow.
- **Control without being there:** hours, prices, messages and staff access can be changed from anywhere, and take effect at once.
- **Safe by design:** only the owner can change settings or see money, and the owner can never be locked out.

---

## Built with security first

Even with invented data, I built Wekabag the way I would for a real client:

- The browser never writes to the database directly. Every change goes through the server, which checks who is asking first.
- Every table is locked down, and only the server's own key can reach it.
- Staff sessions expire after 8 hours and can be ended everywhere at once.
- Payment results are always confirmed with the payment provider, never taken on trust.
- Customer names and phone numbers never appear in web addresses or logs.
- Messages only go to customers who agreed to them.

---

## What it is built on

| Part | Tool |
|---|---|
| Website and dashboard | Next.js, React, TypeScript |
| Database and staff sign-in | Supabase (Postgres) |
| Payments (test mode) | Pesapal and Paystack: M-Pesa, Airtel Money, card |
| Customer messages | WhatsApp Business (test number only) |
| Hosting | Netlify |
| Marketing site | Framer |

All of it runs on free tiers.

---

## In one sentence each

- **Client:** *Book in a minute, know the price, enjoy the day.*
- **Staff:** *Always know the next job, and never hand over the wrong bag.*
- **Admin:** *See every shop and every shilling, from anywhere.*
