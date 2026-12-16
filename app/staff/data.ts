// Server only. Callers must have run requireStaff() first.
import "server-only";
import { db } from "@/lib/server";
import { live, type Booking } from "@/lib/stats";

export const SELECT =
  "select=code,customer_name,status,drop_at,pick_at,total,hold_expires_at,booking_bags(id,tag,bag_size_id),payments(status,amount)";
export type Size = { id: number; name: string; space: number; daily_price: number };

export const sizes = () => db<Size[]>("bag_sizes?select=id,name,space,daily_price&location_id=eq.1&order=id");

/** Everything still open, plus the last 8 days. */
export async function load() {
  const now = Date.now();
  const from = new Date(now - 8 * 864e5).toISOString();
  const [rows, bagSizes, [shop]] = await Promise.all([
    // shortcut: at most 1000 bookings, count in the database when one shop outgrows that
    db<Booking[]>(
      `bookings?location_id=eq.1&or=(status.in.(held,confirmed,stored),drop_at.gte.${from},pick_at.gte.${from})&${SELECT}&order=drop_at&limit=1000`,
    ),
    sizes(),
    db<{ total_space: number; name: string }[]>("locations?id=eq.1&select=total_space,name"),
  ]);
  const space = new Map(bagSizes.map((s) => [s.id, s.space]));
  const open = rows.filter((b) => live(b, now));
  const stored = open.filter((b) => b.status === "stored");
  const used = stored.reduce((sum, b) => sum + b.booking_bags.reduce((s, bag) => s + (space.get(bag.bag_size_id) ?? 1), 0), 0);
  return { now, rows, open, stored, used, space, bagSizes, shop };
}

export const time = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));
export const dayAndTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" }).format(new Date(iso));
export const weekday = (key: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${key}T00:00Z`));
