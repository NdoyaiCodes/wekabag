# 05. Design system

> **Changed on 16 December 2026.** The look is now charcoal and lime, with a light mode in cream. The plum and
> marigold colours and the two older fonts below are retired. The live values are at the top of `app/globals.css`.
> - Dark: page `#0e0f0e`, cards `#222423`. Light: page `#ebe6da`, cards `#fbf8ef`. Lime `#c6f135` is a fill, with dark text on it.
> - Fonts: Manrope for headings, buttons and numbers. Geist for small print, form fields and messages. One regular weight, no bold or italics, and Every Word Starts With A Capital (except typed text and customer messages).
> - The city photo sits only in the top panel. It changes with the chosen city, follows the device's own clock on Auto, or staff pick Day, Evening or Night.
> - On computers the dashboard fits one screen: a tall picture (about 60% of the height) and four roomy cards. The hour by hour plan opens as a pop-up and the week's takings are in Reports. Tablets and phones scroll and show every card.
> - Cards are liquid glass (blur 4), frosted glass (blur 8, the default) or solid. Staff choose in Settings.
> - Weather over the photo follows what the nearest airport last measured (a report up to 90 minutes old, within 25 km), and says "estimate" when it has to use the forecast service instead. Rain is thin and sparse, and only grows with heavier rain. Rain and snow stay inside the top panel and land on its bottom edge. Lightning runs from the logo to the bottom of the screen, fading, with at most two soft pulses every 14 to 30 seconds. Settings can switch effects off.
> - Short tasks open as a pop-up that grows out of the button that was clicked and shrinks back into it. The button stays in its place with a lime outline, lit through the dark page, until the pop-up has closed. What is inside arrives from the top down, one piece after the other, all started within about a second. Phones keep full pages. Pop-ups are laid out to fit without scrolling and scroll only when a list is long. The page behind goes 80% black in day and night mode.
> - Day mode is light everywhere, including what sits on photos: a cream veil and dark text replace the dark veil and white text. Borders are faint lines, never hard ones.
> - Location cards show the name, weather and free spaces; "How to find it" slides down the start point, numbered steps, opening hours, map and Share.
> - Buttons, tabs and dropdowns are pills (50px radius); icon buttons are full circles. Cards keep their softer corners.
> - Lists of filters are tabs on larger screens and one dropdown on phones.
> - Two things scroll inside a screen on computers: the live activity card and the Messages page. Opening a location card may make that page longer.
> - Late pick-ups show as a small stack under the top-right buttons: a grey row turning faintly red, with a red button that sends out waves (opens the chat with the late message ready, or a call if the customer did not agree to messages). On phones and tablets the closed stack is narrow, with only the name and the red button. Pointing at it, or tapping on phones and tablets, drops the rows down and darkens the page by 80%; when the mouse leaves, the page is bright again within about a quarter of a second. Closing one sends it to the bell, which then shows a red dot. Opening or closing a pill takes it off the stack for good. It waits in Alerts, under Overdue pick-ups, until it is marked as read.
> - Ready-made messages are pills. Read more opens the pill into its editor and folds the others away, so the pop-up still fits the screen.
> - Rain and snow fall in front of the whole Today screen, land on the bottom edge of the lowest cards, and pass out of sight through the gaps. Clouds and fog stay on the photo so the words stay readable.
> - Every figure rolls into place digit by digit: when a page loads, when its row arrives in a pop-up, and when it changes. Devices set to less motion show the figure at once.
> - Text in labels is at least 13px, and 12px inside charts. In day mode, green marks on light cards use `--mark`, a darker green, because lime is too pale there.
> - On phones one bar at the bottom holds Today, Bookings, Walk-in, Scan and Messages. Everything that can be tapped is at least 44px tall. Long lists show 20 rows, then "Show 20 more".
> - A pop-up with a half-filled form asks before it closes. Handing over bags asks first, because it cannot be undone.
> - Motion is soft and can be paused; it also respects the device's reduced-motion setting.
> - Eight named transitions: ink wipe (changing theme), rolling digits (live numbers), decoding text (titles, names, codes), drag lift (cards moved by their grip), stacked messages (saves and news), swipe actions (booking and chat rows), drawn tick (money and bags done), fold away (a booking leaving a list).
> - Spacing, tap sizes, wording and accessibility rules below still apply.

The look and voice of Wekabag, so every screen matches. A **design system** is the shared set of colours, type and building blocks.

## 1. Brand

- **Name:** Wekabag (one word, capital W only). "Luggage storage" may describe what it is.
- **Meaning:** *weka* is Swahili for "put" or "keep".
- **Line:** "Drop your bags. Enjoy your day." / "Weka mizigo. Furahia siku yako." (to be checked)
- **Feel:** calm, warm, clear. A trusted counter, not a tech gadget.
- **Logo idea:** the word "wekabag" in the heading font, with a simple luggage tag whose hole forms a dot. Drawn from scratch by you. A text-only logo is fine to start.

**Before going live:** compare the name, colours, fonts and layouts with your earlier client work yourself (I have not seen it), and change anything that looks alike.

## 2. Colours

| Token | Colour | Use | Contrast |
|---|---|---|---|
| `primary` | Plum `#4B1D52` | Buttons, headings, links | White on it: 13.2 |
| `accent` | Marigold `#FFB627` | Timer, highlights; **background only**, with ink text | Ink on it: 9.7 |
| `ink` | `#1F1A24` | Body text | On paper: 16.1 |
| `muted` | `#5F5868` | Secondary text | On paper: 6.4 |
| `paper` | `#FBF8F3` | Page background | |
| `surface` | `#FFFFFF` | Cards and fields | |
| `border` | `#857D8E` | Field outlines | On paper: 3.7 |
| `success` | `#1E6B45` | Paid, collected | White on it: 6.5 |
| `warning` | `#8A5300` | Nearly full, expiring | White on it: 6.3 |
| `danger` | `#B3261E` | Errors, overdue | White on it: 6.5 |

A **token** is a named value, so changing it once changes every screen. **Contrast** measures how readable a colour pair is; normal text needs at least 4.5, outlines at least 3.

**White label:** a client can change name, logo, `primary` and `accent`. The app checks contrast and refuses unreadable choices. Status colours never change.

## 3. Type

Both fonts are free on Google Fonts under the Open Font License, which allows commercial use (keep the licence with the files).

| Role | Font | Size on phone |
|---|---|---|
| Page title | Bricolage Grotesque, bold | 28 |
| Section title | Bricolage Grotesque, semibold | 20 |
| Body and fields | Figtree, regular | 16 (never smaller in fields) |
| Small labels | Figtree, medium | 14 |
| Price | Bricolage Grotesque, bold | 32, numbers of equal width |

Line spacing 1.5 for body text, 1.2 for titles.

## 4. Spacing and shape

- Spacing steps: 4, 8, 12, 16, 24, 32, 48.
- Corners: fields and buttons 10, cards 16, status labels fully round.
- Shadows: very light, only on things that float.
- Icons: Lucide (free, commercial use allowed), always with a text label for actions.

**Depth:** every card, button and field has one slight shadow (`--depth`), and things that float above the page, such as pop-ups, a deeper one (`--lift`). Never a dark block behind cards.

## 5. Components

A **component** is a reusable building block.

| Component | Rules |
|---|---|
| Button | Primary (plum), secondary (outline), danger. 48 high. One primary per screen. Shows a spinner and cannot be tapped twice |
| Text field | Label always visible above; error message below in words |
| Bag stepper | Large − and + with the count between; size picture and name |
| Date and time picker | Uses the phone's own picker; only open hours |
| Price bar | Stays at the bottom: total, hours, bags, main button |
| Hold timer | Marigold strip with minutes left; calm, no flashing |
| Ticket card | QR code large on white, booking code, times, bags, status |
| Status label | Colour **plus** word and icon: Held, Confirmed, Stored, Collected, Cancelled, Expired, No-show |
| Today row (staff) | Name, time, bag count, status, one action button |
| Scan screen | Full-screen camera, typed-code option, big success or refusal panel |
| Stat card (owner) | One number, a label, change since last period |
| Empty, loading, error | Every list has all three, saying what to do next |

## 6. Mobile first

- Design at 375 wide first; then tablet (768) and desktop (1280).
- Main action within thumb reach, at the bottom.
- Tap targets at least 44 by 44, with space between.
- One task per screen in the booking flow; show "step 2 of 3".
- Staff screens use bigger buttons and work one-handed.
- No sideways scrolling; long names wrap.
- The number keypad appears for phone numbers.
- Small changes take about 200 milliseconds and the eight named transitions up to about a second. All of it switches off if the phone asks for reduced motion.

## 7. Tone of voice

Short, friendly, specific. Say what happened and what to do next.

| Say | Not |
|---|---|
| "Only 2 spaces left for that time." | "Capacity constraint exceeded." |
| "Your payment did not go through. Your space is held for 6 more minutes." | "Error! Transaction failed." |
| "Bags received. See you at 18:00." | "Status updated successfully." |

Never blame the user. No jokes about lost or damaged bags.

## 8. English and Swahili

- All text lives in one file per language, never typed directly into screens, even before Swahili arrives (Tier 2).
- English is the default; a visible **EN / SW** switch remembers the choice.
- Leave room for longer text: buttons grow rather than cut words off.
- Dates and money: "Wed 16 Dec, 18:00" and "KSh 500". 24-hour clock.
- **A fluent speaker must check all Swahili before anyone else sees it.** Samples below are drafts.

| English | Swahili (draft) |
|---|---|
| Book now | Weka nafasi sasa |
| Drop-off | Kuacha mizigo |
| Pick-up | Kuchukua mizigo |
| Pay | Lipa |
| Spaces left | Nafasi zilizobaki |
| Cancel booking | Ghairi nafasi |

## 9. Accessibility

Target: **WCAG 2.2 AA**, the common international standard for usability by people with disabilities.

- Text and outlines meet the contrast numbers above.
- Everything works with a keyboard, with a visible focus outline.
- Screen readers get labels for fields, buttons, the QR code and status.
- Meaning is never shown by colour alone.
- Pages still work with text enlarged to 200%.
- The timer is announced occasionally, not every second, and the customer can rebook with details kept.
- The booking code is always shown as text next to the QR code.
