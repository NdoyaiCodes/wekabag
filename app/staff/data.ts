// Server only. Callers must have run requireStaff() first.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { normalisePhone } from "@/lib/booking";
import type { Template } from "@/lib/chat";
import { db } from "@/lib/server";
import { dayKey, live, type Booking, type Opening } from "@/lib/stats";

export const SELECT =
  "select=code,customer_name,status,drop_at,pick_at,total,message_consent,hold_expires_at,day_hours,late_read_at,booking_bags(id,tag,bag_size_id,hourly_price),payments(status,amount)";
export type Size = { id: number; name: string; space: number; hourly_price: number };

export type Shop = {
  id: number; city: string; name: string; address: string; landmark: string; directions: string; lat: number; lng: number;
  total_space: number; daily_goal: number | null; day_hours: number;
} & Opening;

export const shops = cache(() =>
  db<Shop[]>("locations?select=id,city,name,address,landmark,directions,lat,lng,total_space,daily_goal,day_hours,opens_at,closes_at,closed_weekdays&order=id"),
);
/** The shop this device is looking at; the first one until someone chooses. */
export async function currentShop() {
  const all = await shops();
  const chosen = Number((await cookies()).get("shop")?.value);
  return all.find((s) => s.id === chosen) ?? all[0];
}
/** Everyone this shop still has to send money back to, however long ago it was. */
export async function refundsDue() {
  const shop = await currentShop();
  return db<Booking[]>(`bookings?location_id=eq.${shop.id}&payments.status=eq.refund_due&${SELECT.replace("payments(", "payments!inner(")}&order=drop_at&limit=200`);
}

/** The late pick-ups this device has taken off the stack. */
export const hushed = async () => ((await cookies()).get("hushed")?.value ?? "").split(".");
export const sizes = (shop: number) =>
  db<Size[]>(`bag_sizes?select=id,name,space,hourly_price&location_id=eq.${shop}&order=id`);

/** The messages the owner wrote, the same for every shop. */
export const templates = () => db<Template[]>("message_templates?select=id,step,name,body,chosen&order=id");

/** Every shop's bag sizes, for showing what still fits where. */
export const allSizes = () => db<(Size & { location_id: number })[]>("bag_sizes?select=id,name,space,hourly_price,location_id&order=id");

/** Spaces taken right now in every shop, by shop id. */
export async function usedByShop() {
  // shortcut: at most 1000 stored bookings across all shops, count in the database past that
  const rows = await db<{ location_id: number; booking_bags: { bag_sizes: { space: number } }[] }[]>(
    "bookings?status=eq.stored&select=location_id,booking_bags(bag_sizes(space))&limit=1000",
  );
  const used = new Map<number, number>();
  for (const b of rows) used.set(b.location_id, (used.get(b.location_id) ?? 0) + b.booking_bags.reduce((n, bag) => n + bag.bag_sizes.space, 0));
  return used;
}

/** Everything still open, plus recent days. */
export async function load(days = 8) {
  const shop = await currentShop();
  const now = Date.now();
  const from = new Date(now - days * 864e5).toISOString();
  const [rows, bagSizes] = await Promise.all([
    // shortcut: at most 1000 bookings, count in the database when one shop outgrows that
    db<Booking[]>(
      `bookings?location_id=eq.${shop.id}&or=(status.in.(held,confirmed,stored),drop_at.gte.${from},pick_at.gte.${from})&${SELECT}&order=drop_at&limit=1000`,
    ),
    sizes(shop.id),
  ]);
  const space = new Map(bagSizes.map((s) => [s.id, s.space]));
  const open = rows.filter((b) => live(b, now));
  const stored = open.filter((b) => b.status === "stored");
  const used = stored.reduce((sum, b) => sum + b.booking_bags.reduce((s, bag) => s + (space.get(bag.bag_size_id) ?? 1), 0), 0);
  return { now, rows, open, stored, used, space, bagSizes, shop };
}

/** Looks in every shop: a customer may turn up at the wrong one. */
export async function search(query: string, limit = 30): Promise<Booking[]> {
  // only letters, numbers, spaces and + reach the database filter
  const q = query.replace(/[^\p{L}\p{N} +]/gu, "").trim().slice(0, 50);
  if (q.length < 3) return [];
  const phone = normalisePhone(q);
  const filter = /^[0-9a-f]{8}$/i.test(q) ? `code=eq.${q.toUpperCase()}`
    : phone ? `phone=eq.${encodeURIComponent(phone)}`
    : `customer_name=ilike.${encodeURIComponent(`*${q}*`)}`;
  return db<Booking[]>(`bookings?${filter}&${SELECT},locations(name)&order=drop_at.desc&limit=${limit}`);
}

/** Money received since the start of a Nairobi day. Show it to the owner only. */
export const moneySince = async (day: string) =>
  db<{ amount: number; paid_at: string; method: string }[]>(
    `payments?status=eq.paid&paid_at=gte.${day}T00:00:00%2B03:00&select=amount,paid_at,method,bookings!inner(location_id)&bookings.location_id=eq.${(await currentShop()).id}&limit=1000`,
  );
export const sumOn = (money: { amount: number; paid_at: string }[], day: string) =>
  money.filter((p) => dayKey(p.paid_at) === day).reduce((n, p) => n + p.amount, 0);
