# 02. User journeys

A **journey** is the steps one person takes to get something done. Each one lists what can go wrong and what happens then. A **tier** label (T2, T3) means that part arrives after the must-haves.

## Rules used in these journeys

These are invented defaults. The owner can change them.

| Rule | Default |
|---|---|
| Shop hours | 07:00 to 22:00, every day |
| Price | Per bag, per started hour from drop-off, by bag size. Demo prices: small KSh 50, medium 80, large 120 |
| Hold | Space is reserved for 10 minutes while the customer pays |
| Cancel 2 hours or more before drop-off | Full refund |
| Cancel less than 2 hours before drop-off | Half refund |
| After bags are dropped off | No refund |
| Late pick-up | 1 hour free. After that, every started hour since the pick-up time is charged |
| "Pay at location" no-show | Space released 2 hours after the drop-off time |
| Partner commission | 10% of paid bookings from the partner's link |

## The life of a booking

```mermaid
stateDiagram-v2
    [*] --> Held : customer starts paying
    Held --> Confirmed : paid, or chose pay at location
    Held --> Expired : 10 minutes pass
    Confirmed --> Stored : staff check bags in
    Stored --> Collected : staff check bags out
    Confirmed --> Cancelled : customer or shop cancels
    Confirmed --> NoShow : bags never arrive
```

## Customer

### 1. Book (Lena, on her phone)

1. Opens the site and picks drop-off and pick-up date and time.
2. Chooses how many bags of each size.
3. Sees the total price and space left, updating as she changes things.
4. Enters name, phone number and email (email optional).
5. Accepts the storage terms (what may not be stored).
6. Taps **Continue to payment**. Her space is held and a 10-minute timer starts.

| What can go wrong | What happens |
|---|---|
| Not enough space | Button is off; shows how many bags still fit and suggests another time |
| Time is outside shop hours, in the past, or pick-up is before drop-off | Clear message beside the field |
| Wrong phone number format | Asked to fix it before continuing |
| Two people want the last space | The first hold wins; the second is told at once, not after paying |
| Connection drops | Her choices are still filled in when she reloads |

### 2. Pay

1. Chooses M-Pesa, card or pay at location.
2. For M-Pesa or card, pays on Pesapal's test page.
3. Returns to the site, which **checks with Pesapal itself** before confirming.
4. Sees her ticket with a QR code (a square barcode) and receives a WhatsApp message.

| What can go wrong | What happens |
|---|---|
| Payment fails or is abandoned | Can retry while the hold lasts |
| Timer runs out | Space released; offered a fresh booking with details kept |
| Money taken after the hold expired | Confirmed if space is still free; otherwise refunded and told |
| Result still pending | "Checking your payment" screen; no ticket until confirmed |
| Pesapal reports the same payment twice | Counted once |
| She closes the page after paying | The system still confirms and sends the ticket |
| WhatsApp message fails | Ticket stays on screen, goes by email, and staff can see the failure |

### 3. Drop off

1. Gets a reminder before the drop-off time.
2. Arrives and shows the QR code.
3. Staff scan it, count the bags and attach numbered tags.
4. She gets a "bags received" message.

| What can go wrong | What happens |
|---|---|
| More or bigger bags than booked | Staff update the booking; she pays the difference, if there is space |
| Fewer bags | Staff correct the count; refund follows the cancel rules |
| Arrives early | Accepted if there is space |
| Pay at location | Pays at the counter before the bags are accepted |
| Prohibited item declared | Staff decline; booking cancelled with a refund |

### 4. Pick up

1. Shows the QR code.
2. Staff scan it, see the tags and shelf, and hand over the bags.
3. Booking becomes **Collected**; the ticket stops working.

| What can go wrong | What happens |
|---|---|
| Ticket already used | Scan shows when the bags were collected |
| Money still owed (late) | Screen shows the amount; bags released after payment |
| Someone else collects (T3) | They give a one-time code that the customer sent them |
| Bag missing or damaged | Staff record it on the booking and alert the owner |

### 5. Change or cancel

1. Opens the private link from her message.
2. Changes times or bag count, or cancels.
3. Sees the extra cost or refund **before** confirming.
4. Gets an updated message.

| What can go wrong | What happens |
|---|---|
| New time is full | Old booking stays as it was |
| Bags already dropped off | Can only extend the pick-up time |
| Link forwarded or guessed | Links are long and random; contact details are partly hidden |
| Refund cannot be sent automatically | Marked "refund due" for the owner |

### 6. Running late

1. She extends from her link, paying any extra.
2. If she says nothing, the 1-hour grace applies, then the late hours are charged at pick-up.
3. Overdue bags are highlighted on the Today screen (automatic alerts: T3).
4. Arrives after 22:00: collects the next day, extra charge shown.

### 7. Lost ticket

1. Asks on the site to resend it, using her phone number. It is sent only to the number or email on the booking.
2. Or at the counter, staff search by name or phone and check her ID matches before releasing.

| What can go wrong | What happens |
|---|---|
| Someone tries a number to see if it has a booking | The site gives the same reply either way |
| Phone is lost or flat | Counter search plus ID check, recorded on the booking |

## Shop staff (Joy)

### 1. Open the shop

1. Logs in on the shop phone or tablet.
2. **Today** shows arrivals, pick-ups, overdue bags and space left.

| What can go wrong | What happens |
|---|---|
| Forgot password | Reset by email |
| Internet is down | Uses the printed daily list (offline mode is T4) |
| Device left unattended | Signed out after a period of no use |

### 2. Check in

1. Taps **Scan**.
2. Confirms name and bag count.
3. Attaches tags, records the shelf (T2) and a photo (T3).
4. Taps **Check in**.

If the camera fails or the code is unreadable: type the short booking code. A cancelled or wrong-day ticket shows a clear warning.

### 3. Check out

1. Scans the ticket.
2. Collects any amount owed.
3. Gets the listed tags, matches them, hands over.
4. Taps **Collected**.

### 4. Walk-in (no booking)

1. Taps **Walk-in**.
2. Picks bag count and size, enters a phone number.
3. Takes payment and checks in; the ticket is sent by WhatsApp.

The quick three-tap version is T2. If the shop is full, Joy sees this before taking any money. A customer without a phone gets a written booking code.

### 5. Close the day

1. Checks the list of bags still stored.
2. Matches cash taken with the day's total.
3. Notes anything odd and logs out (automatic daily summary: T3).

If cash does not match, she records the difference and a reason. Past payments are corrected with a new entry, never deleted.

## Owner (Daniel)

### 1. Set prices and space

1. Logs in and opens **Settings**, then **Shop**.
2. Sets opening hours, closed days, price per bag size and the daily goal for the shop on screen. (Total space is still changed in the database.)
3. Saves.

The other tabs hold name, password and sign-out (**You**), the ready-made customer messages (**Messages**), colours and motion (**Look**), warnings (**Alerts**) and locking someone out (**Team**).

Price changes apply to new bookings only. Lowering space below what is already booked cancels nothing. Staff can see the shop settings but not change them, and do not see **Team**.

### 2. See revenue

1. Opens **Dashboard**.
2. Picks today, week or month.
3. Sees money received, money still due, refunds, bookings, how full the shop was, and which partner sent what.

Test payments are labelled as test. "Pay at location" counts as money only once staff record it.

### 3. Manage partners (T2)

1. Adds a partner and gets their link and QR code.
2. Reviews commission each month and marks it paid.

Switching a partner off stops new commission; earlier commission stays on record.

## Partner (Amani, hotel)

### 1. Share the link (T2)

1. Receives a personal link and QR card.
2. Hands it to a guest.
3. The guest books as usual; the booking is tagged to the hotel.

| What can go wrong | What happens |
|---|---|
| Guest books later, not from the link | The link is remembered on that device for 7 days |
| Guest used two partners' links | The most recent one gets it |
| Link switched off | Booking still works, with no commission |

### 2. Check commission (T2)

1. Asks the owner for the monthly statement: bookings, amounts, commission.
2. Disputes are checked against the booking list.

Commission is only earned on bookings that are paid and not refunded. A partner never sees guests' phone numbers.
