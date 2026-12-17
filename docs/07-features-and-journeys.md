# 07. Features and journeys for each user

A brainstorm, not a promise. Nothing marked **New** is built. **Built** means it works in the practice copy today. An F number points to `03-feature-list.md`.

## The one idea

Each person has one worry. The app should answer it before they ask.

| Person | Worry | What the app should make them feel |
|---|---|---|
| Customer | "Are my bags safe, and will I be charged more than I expect?" | Light. Bags gone, day free |
| Shop staff | "There is a queue, and I must not hand over the wrong bag" | In control, never blamed |
| Owner | "Is the money right, and is every shop fine without me?" | Calm. Nothing hidden |

## Customer

### Features

| Feature | Why it matters to them | Status |
|---|---|---|
| City and shop choice, live price, daily maximum | No surprise at the end | Built |
| Ticket with QR code, directions, opening hours | Everything needed at the door is on one page | Built |
| More time, or cancel, from the ticket | Plans change on a trip | Built |
| Late charge shown as it grows, and payable | No argument at the counter | Built |
| **1. Quick times:** "Now", "Until 6 pm", "Until tomorrow" | Date boxes are the slowest part of booking | New |
| **2. "Your bags are safe" page:** time received, tag numbers, bag photo | Answers the main worry | New (F18, F27) |
| **3. Messages:** booked, bags received, 1 hour left | They can forget about it | New (F06) |
| Bag size pictures ("fits under a plane seat") | Nobody knows what "medium" is | New (F21) |
| "I'm on my way" button | Bags are ready when they arrive | New (F36) |
| Let a friend collect, with a one-time code | Common with groups | New (F32) |
| Swahili, add to calendar, ticket that works offline | Comfort, and airports have poor signal | New (F14, F25) |

### Best journey

| Moment | What they do | What the app does | Feeling |
|---|---|---|---|
| 1. Find | Picks a city, or opens a link from a hotel | Nearest open shop first, price from the start | "This is easy" |
| 2. Book | Taps "Until 6 pm", adds bags, name, phone | Total always in view; under one minute | "I know the cost" |
| 3. Pay | M-Pesa, card or at the shop | Holds the space, then shows the ticket | "It is done" |
| 4. Arrive | Follows directions, shows the code | Staff greet them by name | "They expected me" |
| 5. Drop | Hands bags over | Sends "bags received" with tags and photo | **Best moment: free** |
| 6. Enjoy | Nothing | One reminder before pick-up, with "Add time" | "They look after me" |
| 7. Collect | Taps "On my way", shows the code | Bags waiting; a thank you, then a review link | "I would do that again" |

## Shop staff

### Features

| Feature | Why it matters to them | Status |
|---|---|---|
| Today, with the next customer and one big button | They never wonder what is next | Built |
| Scan or type a code; walk-in; payment prompts | The three jobs they do all day | Built |
| Late list that the whole team shares | Nobody calls the same customer twice | Built |
| Wrong-shop warning, did not arrive, undo | Mistakes are caught and can be reversed | Built |
| Chats with ready-made messages | Good replies without typing | Built |
| **1. Guided handover:** tick off each tag, then "Collected" turns on | The wrong bag cannot leave by accident | New |
| **2. Walk-in in 3 taps, returning customers remembered** | Queues shrink | New (F16) |
| **3. "On the way" list** | Fetch bags before the customer walks in | New (F36) |
| Photo and damage note at check-in | Protects them in a dispute | New (F27, F37) |
| Shift note: a message to the next person | Nothing is lost at changeover | New (F38) |
| Suggested shelf at check-in | Finding bags takes seconds | New (F17) |
| Their own day: "42 bags, no mistakes" | Pride. Private, never a league table | New |

### Best journey

| Moment | What they do | What the app does | Feeling |
|---|---|---|---|
| 1. Start | Logs in | Reads out the day: arrivals, late bags, last shift's note | "I know where we are" |
| 2. Check in | Scans, tags, takes a photo | Suggests a shelf, sends the customer's message | "Ten seconds, next" |
| 3. Rush | Walk-in after walk-in | Three taps; warns before the shop is full | "I can keep up" |
| 4. Trouble | Late, lost ticket, wrong shop | Says what happened and the one thing to do | "Not my fault, and solved" |
| 5. Hand over | Ticks the tags | Will not finish until all match and the bill is paid | **Best moment: certain** |
| 6. Close | Counts the cash, writes a note | Lists what is still in the shop | "I can go home" |

## Owner

### Features

| Feature | Why it matters to them | Status |
|---|---|---|
| Takings against the goal, reports, CSV | The first thing they look for | Built |
| Prices, hours, daily maximum and goal per shop | No need to ask a developer | Built |
| Refund list, and cash count against what it should be | Money gaps show the same day | Built |
| Message templates; locking a person out | Control of the voice and the keys | Built |
| **1. All shops on one screen,** worst problem first | Today they must switch shop by shop | New (F39) |
| **2. Evening summary by WhatsApp or email** | They stop checking the app at dinner | New (F35) |
| **3. Adding staff, each tied to a shop** | Staff currently see every shop | New (F29) |
| Who did what, with a search | Settles questions fairly | Partly built: live activity (F34) |
| Busy-hour advice: "Saturday fills by 11" | Turns numbers into a decision | New |
| Hotel partner links and monthly commission | New customers without advertising | New (F19) |
| Their own name, logo and colours | Makes Wekabag sellable to others | New (F23) |

### Best journey

| Moment | What they do | What the app does | Feeling |
|---|---|---|---|
| 1. Morning | Glances at the phone | All shops: open or not, anything wrong | "All good" in 5 seconds |
| 2. Daytime | Nothing, unless told | Speaks up only for real trouble: full shop, shop not opened | Trust |
| 3. A problem | Taps the alert | Opens the exact booking, with its history | "I can decide now" |
| 4. Evening | Reads the summary | Takings, cash difference, refunds to send, bags overnight | **Best moment: it adds up** |
| 5. Weekly | Opens Reports | One suggestion, such as a price or staffing change | "I am growing this" |

## What makes it enjoyable

1. **One clear next step** on every screen. Everything else is quieter.
2. **Say the cost before the tap**, every time.
3. **Every mistake has a way back.** If it does not, ask once.
4. **Celebrate quietly:** a tick when bags are safe, not confetti.
5. **People, not numbers:** names first, codes second.
6. **Silence is a feature.** A message only when someone must act, or can relax.

## Suggested order

1. **Safe and informed:** quick times, the "bags are safe" page, messages. Customers feel this first.
2. **Fast counter:** guided handover, 3-tap walk-in, "on the way" list.
3. **Calm owner:** all shops, evening summary, staff per shop. Staff per shop must be done before real customers, because today any staff member can open any shop.
