# One design language: the best of v1 and v2

v1 is the first look (charcoal and lime, glass, sky, effects), archived on `archive/design-v1`. v2 is the look from my Gemini concepts (flat, gold, condensed numbers), on `redesign`. This page lists everything in both and says what the merged look keeps, changes or drops. **Keep** means taken as it is, **change** means kept in a new form, **drop** means left out.

The rule behind every choice: **v2 decides what is shown and where; v1 decides how it feels.** Working screens put the next action first. Warmth comes from shape, colour and a few meaningful touches, not from decoration.

## 1. Colour

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Accent | Lime `#c6f135` used for everything | Gold `#d6b26a` used only for the main action | **Change:** one accent, used the v2 way (the main button, what is selected, figures that matter). Lime recommended: it is already the Wekabag brand and stands out from the many gold dashboards. Gold is the alternative. |
| Dark page | Charcoal `#0e0f0e`, cards `#222423` | Near-black `#0b0b0a`, panels `#121211` | **Keep v1's charcoal:** softer, and the cards stand out better |
| Light page | Warm cream `#ebe6da`, cards `#fbf8ef` | Off-white `#f3f1eb`, white panels | **Keep v1's cream:** warmer, less clinical |
| Status colours | Green and red, with lime mixed in | Green, amber and red, only for status | **Keep v2:** colour always means something; amber added for "owes money" |
| Light mode greens | `--mark`, a darker green on light cards | none | **Keep v1:** the accent gets a darker shade on light cards so it stays readable |

## 2. Shape

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Panels and cards | 12 to 16px corners | 3px, nearly square | **Change:** 14px corners on panels |
| Tiles inside panels, inputs | 9 to 12px | 3px | **Keep v1:** 10px |
| Buttons | Pills (fully rounded) | Square, mono capitals | **Change:** pills for buttons, tabs, chips and the Client/Staff/Admin switch, with v2's wording and colour rules |
| Icon buttons | Circles | Squares | **Keep v1:** circles |
| Queue rows, table rows | Rounded rows with gaps | Square rows split by lines | **Keep v2:** rows split by faint lines inside a rounded panel; dense, quick to scan |
| Borders | Faint lines | Thin solid lines | **Keep v1:** faint lines, never hard ones |
| Shadows | Slight shadow on every card | None | **Change:** no shadow on panels; a soft shadow only on things that float (pop-ups, toasts, the phone bar) |

## 3. Surfaces and pictures

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Glass cards (liquid, frosted, solid) | Yes, chosen in Settings | No | **Drop** on working screens and drop the Settings choice. Glass only where text sits on a photo. |
| City photo | Tall photo on the staff Today screen, changes with city and time of day | None | **Change:** move it to the customer side (top of the booking page and the ticket) for warmth and a sense of place. The staff desk keeps the space for work. |
| Day/evening/night photo | Yes | No | **Keep** on the customer photo only |
| Weather | Live from the nearest airport, shown with rain, snow, lightning, clouds and fog | Temperature next to the clock | **Change:** keep the live airport weather as a chip (icon, °C, "estimate" when guessed). Drop the falling rain, snow, lightning and fog. |
| Shop picture cards ("How to find it") | Slide-down steps, hours, map link, Share | Shop details panel with an Open in maps link | **Keep v1's steps and Share** inside the v2 panel |

## 4. Type

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Main font | Manrope (headings, buttons, numbers) | Inter (text) | **Keep Manrope:** its round shapes suit rounded corners and feel friendlier |
| Small print and fields | Geist | IBM Plex Mono labels | **Change:** Plex Mono only for codes, times, phone numbers and money in tables; Manrope for everything else. Geist dropped. |
| Big numbers | Manrope | Barlow Condensed capitals | **Keep v2:** condensed numbers fit more and read at a glance |
| City names | Sacramento script | none | **Drop** |
| Capitals | Every Word Capitalised | Mono labels in all capitals | **Change:** normal sentence case. Small all-capital labels only for section titles. |
| Weight | One weight, no bold | Regular and semibold | **Keep v2:** two weights, so importance shows in weight as well as size |
| Numbered section titles (01, 02…) | No | Yes | **Keep v2** |

## 5. Movement

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Rolling digits | Every number, on load and on change | Kept from v1 | **Change:** roll only when a number changes, so movement means "this just changed" |
| Pop-ups growing from the pressed button | Yes, contents arrive one by one | Not used on the new screens | **Keep the grow and shrink**, contents appear together (no one-by-one wait) |
| Ink wipe when changing theme | Yes | Yes (still there) | **Keep:** the new colours spill out from the theme button; a plain fade for reduced motion |
| Decoding text (letters scrambling) | Titles, names, codes | No | **Drop:** slows reading of the most important words |
| Drawn tick | When money or bags are done | No | **Keep:** clear "done" feedback at the moments that matter |
| Stacked toasts | Saves and news | Kept for new bookings | **Keep** |
| Swipe actions on rows (phone) | Yes | No | **Keep** on phones |
| Fold away (a booking leaving a list) | Yes | No | **Keep** |
| Drag lift (moving cards by a grip) | Yes | No | **Drop:** the new layout is fixed, nothing to rearrange |
| Weather animation | Rain, snow, lightning | No | **Drop** |
| Late pick-up drop-down stack | Removed earlier | No | **Stays dropped:** late bags live in the Overdue figure, the queue and Alerts |
| Reduced motion | Respected, plus a Settings switch | Respected | **Keep both** |

## 6. Layout

| Item | v1 | v2 | Merged |
|---|---|---|---|
| Staff Today | Photo hero (60% height) plus four cards, many widgets | Figures strip, queue with an action on every row, next customer, live feed, space by size | **Keep v2** |
| Owner view | Same as staff, takings hidden from staff | All 10 shops: five figures, 30-day line, alerts, shop table, shortcuts | **Keep v2** |
| Booking page | Single column with steps and a price bar | Five numbered steps, shop panel, live price with the saving | **Keep v2**, with v1's photo at the top |
| Fits one desktop screen | Yes | Yes | **Keep** |
| Hour-by-hour plan | Pop-up | Not on the new desk | **Keep** as a pop-up from the "Next" figure |
| Shelf map | Own page | Linked from capacity | **Keep** |
| Charts | Bars, gauge, timeline | Line chart, thin meters | **Change:** line for trends, meters for space, bars in Reports. Gauge and timeline dropped (both hard to read exactly). |
| Phone bottom bar | Today, Bookings, Walk-in, Scan, Messages | Same | **Keep** |
| Filters | Tabs on computers, one dropdown on phones | Tabs that scroll sideways | **Keep v1** |
| Search | Icon that opens with ⌘K | A full search box | **Keep v2**, ⌘K still works |
| Header | Logo, tabs, icons | Shop picker, search, tabs, switch, clock and weather | **Change:** the tabs move into a side menu; the top bar keeps a greeting, search, weather, theme and bell |
| Main menu | Tabs across the top | Tabs across the top | **New: side menu** on staff and owner pages (see section 9) |

## 7. Behaviour (both agree; all kept)

- Everything tappable is at least 44px tall. Labels at least 13px.
- Long lists show 20 rows, then "Show 20 more".
- A half-filled pop-up asks before closing. Handing over bags asks first.
- Light and dark mode, chosen with one button; dark is the default.
- The red bell dot for unread late pick-ups and the new-booking toast and dot.

## 8. Settings to remove

The glass choice and the weather effects switch go, since glass and weather effects go. The motion switch, theme and sky/time-of-day choice (customer photo) stay.

## 9. Side menu (staff and owner pages)

A fixed menu down the left side replaces the tabs across the top, so every page is one click away and the current page is always visible.

- **Top:** the Wekabag logo, then the shop picker (which shop this device works for).
- **Work** (everyone): Today, Bookings, Walk-in, Scan ticket, Messages (unread count), Alerts (count), Shelf map.
- **Business** (owner only): All shops, Reports, Team, Settings. Staff see Reports only if allowed, and never takings.
- **Bottom:** the Client / Staff / Admin switch, then the signed-in person (photo or initials, name, role) with Log out.
- **Look:** icon plus word on every item; the current page is a filled pill in the accent colour; counts are small round badges; group names are small capital labels.
- **Collapse:** a button folds the menu to icons only (with names shown on hover), remembered per device. Laptops under 1280px wide start folded.
- **Keyboard:** ⌘K search still works from anywhere.
- **Phones:** no side menu; the bottom bar keeps Today, Bookings, Walk-in, Scan and Messages, and a Menu button opens the full list as a sheet from the left.

## Building order

1. Tokens: colours, corners, fonts and shadows in one place.
2. The three rebuilt screens (booking, staff desk, owner overview) move to the merged tokens.
3. Bring back the kept movements (pop-up grow, digits on change, tick, swipe, fold away).
4. Customer photo with time of day, and the weather chip.
5. Rebuild the remaining pages one at a time: ticket page, bookings, booking details, messages, alerts, reports, settings, walk-in, end of day.
6. Remove the dropped code (glass, sky effects, decoding text, gauge, timeline, script font).
