# Wekabag design system, version 2

The fresh look from my Gemini concept images (`design/inspiration/`). The first design is kept on the `archive/design-v1` branch and the `design-v1` tag.

## Feel

A working counter, not a showroom. Flat panels on near-black, thin rules, one warm gold accent, big condensed numbers and small mono labels. No glass, no glow, no sky. Everything a person needs right now is on one screen.

## Colour

| Token | Dark | Light | Use |
|---|---|---|---|
| `--bg` | #0b0b0a | #f3f1eb | page |
| `--pane` / `--pane2` | #121211 / #191917 | #ffffff / #f7f5ef | panels, group heads |
| `--line` / `--line2` | #2a2925 / #3a3833 | #e1ddd2 / #cfcabd | rules, borders |
| `--ink` / `--muted` / `--faint` | #ebe9e2 / #8e8b82 / #67645c | #171612 / #6b675d / #9a958a | text |
| `--gold` | #d6b26a | #9a7428 | the one accent: main button, selected, figures that matter |
| `--ok` / `--warn` / `--bad` | green / amber / red | darker shades | status chips only |

Dark is the default. Light is one press away.

## Type

- **Barlow Condensed** (`--font-script`): big numbers and headings, capitals, weight 600.
- **IBM Plex Mono** (`--font-support`): labels, codes, times, phone numbers, chips, buttons. Capitals with wide spacing.
- **Inter** (`--font-main`): names, sentences, form fields.

## Pieces

- **Panel**: flat, 1px border, 3px corners, a numbered mono title (`06 Revenue trend`).
- **Strip**: a row of big figures split by rules (desk and owner tops).
- **Chip**: small mono capitals on a tinted ground: booked (green), owes or overdue (amber or red), in storage (plain), collected (outlined).
- **Button**: mono capitals. Gold for the one next step, outlined gold for the others, red outline for late bags.
- **Queue row**: time, name, code, phone, bags, chip, action. On a phone it folds into time, name and chip over a full-width button.

## The three screens

- **Client** (`/book`): five numbered steps on the left (shop, times, bags, contact, payment), the shop's details and the live price on the right. On a phone the price and button stay pinned to the bottom.
- **Staff desk** (`/staff` for staff): free spaces, bags stored, next customer and late bags across the top; today's queue with tabs; next customer, live activity and space by bag size on the side.
- **Owner overview** (`/staff` for the owner): five numbered figures for every shop, the 30-day takings line, critical alerts, a table of every shop, and shortcuts to settings.

On a desktop the desk and overview fit the screen without scrolling; long lists scroll inside their panel. Phones scroll the page.

## Still in the old look

Bookings, messages, alerts, reports, settings and the ticket page pick up the new colours and fonts but keep their old layout until each is rebuilt.
