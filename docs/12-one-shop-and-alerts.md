# 12. One shop, shelves per bag size, and who gets which alert

This plan has not been built yet. It sets out what I want, so the demo data tells a believable story instead of being random.

## 1. One shop, with its own shelves for each size

Wekabag starts with **one shop: Nairobi CBD, Moi Avenue**. The other nine demo shops are removed.

The shop has separate shelves for each size, and bags do not share shelves:

| Size | Spaces | Fits |
|---|---|---|
| Small | 25 | Daypacks, laptop bags, shopping |
| Medium | 18 | Backpacks, carry-on trolleys |
| Large | 10 | Suitcases, hiking packs |

**What changes:**

- **Booking.** The customer sees spaces left for each size, for the time they picked, for example "Small: 7 left · Medium: 2 left · Large: full". A size that is full for those hours can't be added. A small bag never takes a large shelf without asking (see the decision below).
- **Staff desk.** The "Free space" card shows three bars, one per size, instead of one total. "Space by bag size" becomes the real shelf count: "Large 8 of 10 used".
- **Shelf map.** The shelf map shows three rows of numbered spaces (S1–S25, M1–M18, L1–L10). Checking in a bag gives it a space, and its tag shows that space.
- **Owner overview.** It shows the same three bars. "Every shop" becomes a single row until a second shop is added.

**A decision for you:** when small shelves are full, may a small bag go on a free medium shelf, still at the small price? I suggest yes, but only at the counter: staff choose to do it, and the website never does it by itself.

## 2. Adding a shop

Only the owner can add a shop: Shops → **Add a shop**. A new shop starts as a **draft**, so customers can't book it until it's ready.

1. **Where.** Name, city, street address, nearest landmark and how to find it (one or two lines), plus a pin for maps.
2. **When.** Opening and closing hours, closed days, and the most hours charged in a day (the daily cap).
3. **Shelves.** Spaces for each size. The owner can only lower this later if no bags are using those shelves.
4. **Prices.** Price an hour for each size. The form shows the daily cap next to each price, so the owner sees the most a customer can pay.
5. **People.** Which staff work there. Staff only see the shops they are given.
6. **Messages.** The WhatsApp number customers reply to, with the shop's own message wording or the default.
7. **Check and open.** A preview of the customer booking page for that shop, then **Open for bookings**. The shop's photo, weather and directions appear on the booking page.

The server checks every step: owner only, no blank or impossible values, and prices within a sane range. Closing a shop later stops new bookings but keeps every past booking.

## 3. Who gets which alert

**C** = customer, **S** = staff on shift, **O** = owner.

| Alert | C | S | O | How it arrives |
|---|---|---|---|---|
| Booking confirmed, with ticket and QR | ● | | | WhatsApp, plus the booking page |
| Reminder: drop-off in 1 hour / pick-up in 1 hour | ● | | | WhatsApp |
| Bags checked in / bags collected | ● | ● | | WhatsApp to the customer, a live activity line for staff |
| New online booking for today | | ● | ● | Bell dot and a toast on the desk; a line in the owner feed |
| Customer arriving in 15 minutes | | ● | | A row lights up in Today's queue |
| Pick-up is late (30 min, then 2 h) | ● | ● | ● | WhatsApp to the customer, a red "Late" card for staff, owner sees it in Needs you |
| Bags still here after the shop closed | ● | ● | ● | WhatsApp with next-day hours; red on the desk; owner alert |
| Size almost full (2 spaces left) | | ● | ● | Amber bar on Free space; the booking page shows "Only 2 left" |
| Size full for a time slot | | ● | ● | Grey on the booking page; staff see "Large full 14:00–18:00" |
| Payment failed or still waiting | ● | ● | | WhatsApp link to pay again; amber "Owes" chip in the queue |
| Customer sent a WhatsApp message | | ● | ● | Unread badge on Messages |
| Refund owed (cancelled after paying) | ● | | ● | Customer is told when it's sent; owner sees it in Needs you |
| Cash count short or over at end of day | | | ● | Owner alert with the amount and who counted |
| Booking changed or extended | ● | ● | | WhatsApp with the new time and price; a line in the feed |
| Bag never collected after 30 days | ● | | ● | WhatsApp warnings at 7 days, 3 days and 1 day; owner sees the list |
| Staff member locked out / password changed | | ● | ● | An email-style notice on the account page |
| Daily summary | | | ● | One card each morning: yesterday's takings, bags, late pick-ups, any problems |

The rule I follow: **the customer only hears about their own booking. Staff hear what needs a hand today. The owner hears about money, trends and anything staff couldn't fix.**

## 4. Real situations, good and bad, for the demo data

Each one is something that really happens at a luggage counter. The demo data is built so each one shows up somewhere you can see it.

**Good**

- **A cruise or tour group books 12 medium bags at once.** It shows as one booking with 12 tags. The desk shows "Group · 12 bags" and the medium bar jumps.
- **A regular comes back for the third time.** A small "Returning" chip appears by their name. The owner sees the share of repeat customers in Reports.
- **A busy Saturday breaks the daily goal.** The takings card turns green and shows "Goal met at 15:20".
- **A customer leaves a thank-you message on WhatsApp.** It appears in Messages, and staff can mark it as feedback.

**Bad, and how each one shows up**

- **Late pick-up.** The customer's flight is delayed and they message "can you wait?". Their row goes red in the queue, and "Late pick-ups 1" turns red. Staff see the message on the next-customer card, extend the time with one button, and the extra cost is shown before saving.
- **No-show.** A booking passes its drop-off time by 2 hours. It moves to "Did not arrive", the space is given back, and the owner decides whether a refund is due.
- **A size runs out.** Large is full from 12:00 to 18:00. Customers can't add large bags for those hours, and staff see "Large full until 18:00" on Free space.
- **Payment didn't go through.** The M-Pesa prompt timed out. The booking is held for 15 minutes with an amber "Waiting for payment" chip. The customer gets a pay-again link, and if they don't pay the hold ends by itself.
- **Wrong bag handed over.** It is prevented rather than reported: hand-over needs a scan of the ticket QR, and the tag numbers must match. A mismatch shows a red stop screen.
- **Damaged bag claim.** The customer says a zip broke. Staff open the booking and add a "Problem" note with a photo. It goes to the owner's Needs you list until the owner closes it.
- **Bags left overnight.** The shop closes with 2 bags still here. Both customers get a WhatsApp with tomorrow's hours. The owner's morning card lists them, and the next day's price is added.
- **Cash short at end of day.** Staff count KSh 5,950 but the system expects 6,200. The owner sees "Cash short KSh 250 · counted by Joy" with the day's cash payments listed.
- **Suspicious item.** Staff refuse a bag at check-in. They tap "Refused at counter" with a reason. The booking is cancelled with a refund, and the owner sees it.
- **Never collected.** A bag passes 30 days. After three warnings it shows on the owner's "Unclaimed" list with the customer's last contact.

## 5. How the information is shown

- **Colour means one thing each, everywhere.** Red means act now: late, refused, wrong bag. Amber means watch: owes money, almost full, cash difference. Green means done or good. Sky blue is the one action to press next.
- **The desk answers "what do I do next?"** The next customer card always holds the single most urgent thing. Red items jump to the top of the queue.
- **The owner's Needs you list holds money and trust problems only.** Each item has one button to deal with it, and it leaves the list once it's dealt with.
- **The customer sees plain sentences, never codes.** For example: "Your bags are safe at Moi Avenue. Pick-up by 18:00 today."
- **Numbers roll only when they change**, so movement on the screen always means "this just changed".
