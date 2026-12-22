// Server only. Callers must have run requireStaff() first.
import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { normalisePhone } from "@/lib/booking";
import type { Template } from "@/lib/chat";
import { redirect } from "next/navigation";
import { db } from "@/lib/server";
import { ownShops, requireStaff, worksAt } from "@/lib/staff";
import { dayKey, live, onShelf, type Booking, type Opening } from "@/lib/stats";

export const SELECT =
  "select=code,customer_name,phone,source,created_at,location_id,status,drop_at,pick_at,total,message_consent,hold_expires_at,day_hours,late_read_at,booking_bags(id,tag,bag_size_id,hourly_price,shelf_size_id,status),payments(status,amount)";
export type Size = { id: number; name: string; space: number; shelves: number; hourly_price: number };

export type Shop = {
  id: number; city: string; name: string; address: string; landmark: string; directions: string; lat: number; lng: number;
  total_space: number; daily_goal: number | null; day_hours: number; status: "draft" | "open" | "closed" | "inactive";
} & Opening;

/** Every shop, for names and addresses only. Lists and counters use shops(). */
export const everyShop = cache(() =>
  db<Shop[]>("locations?select=id,city,name,address,landmark,directions,lat,lng,total_space,daily_goal,day_hours,status,opens_at,closes_at,closed_weekdays&order=id"),
);
/** The shops the signed-in person works at: every shop for an owner. */
export const shops = cache(async () => {
  const [staff, all] = await Promise.all([requireStaff(), everyShop()]);
  return all.filter((s) => worksAt(staff, s.id));
});
/** The shop this device is looking at; the first one until someone chooses. */
export async function currentShop() {
  const all = await shops();
  if (!all.length) redirect("/staff/no-shop");
  const chosen = Number((await cookies()).get("shop")?.value);
  return all.find((s) => s.id === chosen) ?? all.find((s) => s.status === "open") ?? all[0];
}
/** Everyone this shop still has to send money back to, however long ago it was. */
export async function refundsDue() {
  const shop = await currentShop();
  return db<Booking[]>(`bookings?location_id=eq.${shop.id}&payments.status=eq.refund_due&${SELECT.replace("payments(", "payments!inner(")}&order=drop_at&limit=200`);
}

export const sizes = (shop: number) =>
  db<Size[]>(`bag_sizes?select=id,name,space,shelves,hourly_price&location_id=eq.${shop}&order=id`);

/** The messages the owner wrote, the same for every shop. */
export const templates = () => db<Template[]>("message_templates?select=id,step,name,body,chosen&order=id");

/** Every shop's bag sizes, for showing what still fits where. */
export const allSizes = () => db<(Size & { location_id: number })[]>("bag_sizes?select=id,name,space,shelves,hourly_price,location_id&order=id");

/** Every stored bag right now, in every shop, for counting shelves by size. */
export const storedEverywhere = () =>
  // shortcut: at most 1000 stored bookings across all shops, count in the database past that
  db<Booking[]>(`bookings?status=eq.stored&${SELECT}&limit=1000`).then(onShelf);

/** Everything still open, plus recent days. */
export async function load(days = 8) {
  const shop = await currentShop();
  const now = Date.now();
  const from = new Date(now - days * 864e5).toISOString();
  const [rows, bagSizes] = await Promise.all([
    // shortcut: at most 1000 bookings, count in the database when one shop outgrows that
    db<Booking[]>(
      `bookings?location_id=eq.${shop.id}&or=(status.in.(held,confirmed,stored),drop_at.gte.${from},pick_at.gte.${from})&${SELECT}&order=drop_at&limit=1000`,
    ).then(onShelf),
    sizes(shop.id),
  ]);
  const space = new Map(bagSizes.map((s) => [s.id, s.space]));
  const open = rows.filter((b) => live(b, now));
  const stored = open.filter((b) => b.status === "stored");
  const used = stored.reduce((sum, b) => sum + b.booking_bags.reduce((s, bag) => s + (space.get(bag.bag_size_id) ?? 1), 0), 0);
  return { now, rows, open, stored, used, space, bagSizes, shop };
}

/** Looks in every shop this person works at: a customer may turn up at the wrong one. */
export async function search(query: string, limit = 30): Promise<Booking[]> {
  // only letters, numbers, spaces and + reach the database filter
  const q = query.replace(/[^\p{L}\p{N} +]/gu, "").trim().slice(0, 50);
  if (q.length < 3) return [];
  const phone = normalisePhone(q);
  const staff = await requireStaff();
  // a bag tag, like A950: the booking of the bag with that tag in our care now
  if (/^[A-Za-z]{0,4}\d{1,8}$/.test(q) && !phone && !/^[0-9a-f]{8}$/i.test(q)) {
    const bags = await db<{ booking_id: string }[]>(`booking_bags?tag=eq.${q.toUpperCase()}&status=in.(stored,missing)${ownShops(staff)}&select=booking_id&limit=5`);
    if (bags.length) return db<Booking[]>(`bookings?id=in.(${bags.map((b) => b.booking_id).join(",")})&${SELECT},locations(name)&limit=${limit}`);
  }
  const filter = /^[0-9a-f]{8}$/i.test(q) ? `code=eq.${q.toUpperCase()}`
    : phone ? `phone=eq.${encodeURIComponent(phone)}`
    : `customer_name=ilike.${encodeURIComponent(`*${q}*`)}`;
  return db<Booking[]>(`bookings?${filter}${ownShops(staff)}&${SELECT},locations(name)&order=drop_at.desc&limit=${limit}`);
}

/** Money received since the start of a Nairobi day. Show it to the owner only. */
export const moneySince = async (day: string) =>
  db<{ amount: number; paid_at: string; method: string }[]>(
    `payments?status=eq.paid&paid_at=gte.${day}T00:00:00%2B03:00&select=amount,paid_at,method,bookings!inner(location_id)&bookings.location_id=eq.${(await currentShop()).id}&limit=1000`,
  );
export const sumOn = (money: { amount: number; paid_at: string }[], day: string) =>
  money.filter((p) => dayKey(p.paid_at) === day).reduce((n, p) => n + p.amount, 0);

export type NetBooking = Pick<Booking, "status" | "drop_at" | "pick_at" | "total" | "day_hours" | "hold_expires_at" | "late_read_at" | "booking_bags" | "payments"> & {
  location_id: number; source: string; created_at: string;
};
/** Every shop at once, for the owner: what is open now and what was booked today, money for 30 days, refunds and today's cash counts. */
export async function network(now: number) {
  const today = dayKey(now);
  const from = new Date(Date.parse(`${today}T00:00:00+03:00`) - 30 * 864e5).toISOString();
  // shortcut: up to 5000 open bookings and 10000 payments, count in the database once the shops outgrow that
  const [rows, money, refunds, counts] = await Promise.all([
    db<NetBooking[]>(
      `bookings?or=(status.in.(held,confirmed,stored),created_at.gte.${today}T00:00:00%2B03:00,pick_at.gte.${today}T00:00:00%2B03:00)&select=location_id,source,created_at,status,drop_at,pick_at,total,day_hours,hold_expires_at,late_read_at,booking_bags(bag_size_id,hourly_price,status),payments(status,amount)&limit=5000`,
    ).then(onShelf),
    db<{ amount: number; paid_at: string; method: string; bookings: { location_id: number } }[]>(
      `payments?status=eq.paid&paid_at=gte.${from}&select=amount,paid_at,method,bookings!inner(location_id)&limit=10000`,
    ),
    db<{ code: string; customer_name: string; location_id: number; payments: { amount: number }[] }[]>(
      "bookings?select=code,customer_name,location_id,payments!inner(amount)&payments.status=eq.refund_due&limit=200",
    ),
    db<{ location_id: number; expected: number; counted: number }[]>(`cash_counts?day=eq.${today}&select=location_id,expected,counted&order=id.desc`),
  ]);
  return { rows, money, refunds, counts };
}
