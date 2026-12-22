# 09. Redesign: a fresh start

I am starting the design language again, from images I generated with Gemini. This covers how things look, and also what information each screen shows and how it is shown.

## The first design is kept, not lost

| What | Where |
|---|---|
| The first design, exactly as it was | Git branch `archive/design-v1` and the tag `design-v1`, on GitHub too |
| How to open it again | `git switch archive/design-v1`, then run the app as usual |
| Its write-up | `docs/05-design-system.md` and `docs/08-wekabag-overview.md` describe it |

Nothing on the archive branch changes from now on.

## What the new design takes over, and what stays

| Part | Plan |
|---|---|
| Screens, layout, colours, type, motion | **New.** Rebuilt from the Gemini images |
| What each screen shows and in what order | **New.** Decided from the images and the three users' needs |
| Database, bookings, prices, payments, messages | **Kept.** They already work and are tested. The new screens use them |
| Security rules (server checks, sign-in, owner-only parts) | **Kept, always** |

## Steps

1. Put the Gemini images in `design/inspiration/`, named by user: `client-1.png`, `staff-1.png`, `admin-1.png` and so on.
2. I read them and write a new short design system: colours, type, spacing, components, and what each screen shows.
3. I agree it with myself before any code changes.
4. Rebuild the screens one user at a time on the `redesign` branch: Client, then Staff, then Admin.
5. When the new design is finished and checked, it replaces the old one on the live site.
