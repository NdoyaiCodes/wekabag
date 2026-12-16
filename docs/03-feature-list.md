# 03. Feature list

Every planned feature, ranked. **Done when** is the test a feature must pass (the technical term is *acceptance criteria*). Rules such as refunds and grace periods are in `02-user-journeys.md`.

- **Tier:** 1 must have, 2 premium, 3 nice to have, 4 later. A tier is finished and tested before the next starts.
- **Effort:** S small, M medium, L large. These are rough comparisons, not time estimates.
- **➕** marks an addition I am suggesting, beyond the original list.

## Tier 1: must have

| ID | Feature | Effort | Done when |
|---|---|---|---|
| F01 | Booking with live price and space left | L | Price and space update as dates and bags change. Impossible times are refused. Price charged equals price shown |
| F02 | 10-minute hold with timer | M | Space is reserved at payment and released after 10 minutes. Two people trying for the last space: only one succeeds |
| F03 | Test payments: M-Pesa, card, pay at location | L | Booking is confirmed only after the server checks with Pesapal. Repeated notices count once. Late payment with no space is refunded or marked "refund due" |
| F04 | Staff login and Today screen | M | Staff pages cannot open without login. Today shows arrivals, pick-ups, overdue and space left |
| F05 | QR ticket with scan check-in and check-out | L | Scan opens the right booking in under 15 seconds. Typed code works too. A used or cancelled ticket is refused with a reason. Money owed, including late days, shows before handover |
| F06 | WhatsApp confirmation and reminder | M | Confirmation arrives within 1 minute on an approved test number. Reminder sends once. A failure is visible to staff and email is sent instead |
| F07 | Revenue dashboard | M | Today, week and month totals match the payment records exactly. Only the owner can see it |
| F08 | Change or cancel from a link | L | Refund or extra cost shows before confirming. Refund rules applied correctly. A full new time slot leaves the old booking unchanged |
| F09 | Basic security and backups | M | Customers cannot read other bookings. Secret keys are not in the code or browser. A backup has been restored once as a test |
| F10 ➕ | Owner settings | M | Owner changes prices, total space, hours and closed days. New bookings follow them; old ones keep their price |
| F11 ➕ | Basic walk-in | S | Staff create, take payment and check in a booking at the counter. A full shop blocks it first |
| F12 ➕ | Find a booking and resend ticket | S | Staff search by name, phone or code. A customer's resend request goes only to the contact on the booking and reveals nothing to others |
| F13 ➕ | Message preview screen | S | Every message the system sends can be read in the dashboard, so a demo works even if WhatsApp cannot reach the viewer |

## Tier 2: premium

| ID | Feature | Effort | Done when |
|---|---|---|---|
| F14 | English and Swahili | M | Customer can switch language on any page; ticket and messages follow the choice. Swahili checked by a fluent speaker |
| F15 | Prices that change with demand | M | Owner sets the rules (for example, higher when over 80% full). Price is fixed once held |
| F16 | Walk-in in 3 taps | M | A common walk-in (one medium bag, cash, returning phone number) takes 3 taps plus the number |
| F17 | Shelf or slot assignment | M | Check-in suggests a free slot; check-out shows it. One slot is never given twice |
| F18 | Live bag tracking page | M | Customer's link shows booked, stored or collected within a minute of a scan. It shows status, not physical location |
| F19 | Partner links with source tracking | M | Bookings from a partner link are tagged; monthly commission is correct after refunds |
| F20 | Promo codes | S | Code applies the right discount, respects expiry and use limit, and cannot make a price negative |
| F21 | Bag size guide, map and directions | S | Sizes shown with examples. One tap opens directions in a map app |
| F22 | Demo mode with self-resetting data | M | Invented data restores itself on a schedule. Demo can never send messages to unapproved numbers or take real money |
| F23 | White label (name, logo, colours) | L | Changing one settings screen rebrands the site, ticket, emails and dashboard, with text still readable |
| F24 ➕ | Guided demo tour | S | A prospect can switch between customer, staff and owner views and follow short hints without help |
| F25 ➕ | Add to calendar and saveable ticket | S | Drop-off and pick-up add to a phone calendar. Ticket can be saved and shown without internet |
| F26 ➕ | Printable bag tags | S | Check-in prints tags with booking code, bag number and pick-up time |

## Tier 3: nice to have

| ID | Feature | Effort | Done when |
|---|---|---|---|
| F27 | Bag photo at drop-off | M | Photo is attached to the booking, seen only by staff and that customer, and deleted after a set period |
| F28 | Extras and upsells | M | Customer adds an extra (for example, a bag wrap); price and revenue include it |
| F29 | Staff roles | M | Staff, manager and owner each see only what they are allowed, tested by trying the others |
| F30 | Overdue alerts and late-hour charges | M | Overdue bookings alert staff and customer automatically; the charge is added for each started hour |
| F31 | Review request | S | Sent once after pick-up; customer can opt out |
| F32 | Pick-up by someone else (one-time code) | M | Code works once, for one booking, and expires; use is recorded |
| F33 | Unfinished-booking WhatsApp nudge | S | Sent once, only if the customer agreed to messages, and not if they booked since |
| F34 | Activity log and Excel export | M | Important actions show who and when and cannot be edited. Export matches the screen |
| F35 | Daily summary | S | Owner receives the day's bookings, money and overdue bags after closing |
| F36 | Arrival time button | S | Customer sends "arriving in 15 / 30 / 60 minutes"; it shows on Today |
| F37 ➕ | Drop-off condition notes | S | Staff tick existing damage at check-in; customer receives a copy |
| F38 ➕ | Shift handover note | S | Staff leave a note that the next person sees on Today |

## Tier 4: later

Listed to show where the product can grow. Not promised for the first version.

| ID | Feature | Effort | Done when |
|---|---|---|---|
| F39 | Several locations | L | Each shop has its own space, prices and staff; owner sees all |
| F40 | Corporate and event accounts with invoicing | L | One account books many bags and receives one correct invoice |
| F41 | AI WhatsApp assistant | L | Answers common questions, never invents prices, hands over to a person when unsure |
| F42 | Offline staff mode | L | Check-ins made without internet sync later with no duplicates |
| F43 | Price suggestions | M | Suggests a price with its reason; nothing changes without owner approval |
| F44 | Loyalty, vouchers and referrals | L | Rewards are granted and redeemed once, with a clear balance |
| F45 | Plan levels and pricing page | M | White-label buyers see what each plan includes; limits are enforced |
| F46 | Status page, claims form and two-step login | M | Outages are shown; claims are tracked; owner login needs a second code |

## Things to keep in mind

- **Two-step login (F46)** sits in Tier 4, but I recommend turning it on for the owner account before any real client uses the system.
- **Email (Resend)** is the backup for F06 and F12. It may need your own domain to reach other people (to check).
- **Photos (F27)** are personal data, so they need a deletion date from the start.
