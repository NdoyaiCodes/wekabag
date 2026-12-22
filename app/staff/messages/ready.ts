// Server only. Callers must have run requireStaff() first.
import "server-only";
import { bagsText, branchOf, fill, paidText, stepOf, type Facts, type Template } from "@/lib/chat";
import { db, linkToken, siteUrl } from "@/lib/server";
import type { Staff } from "@/lib/staff";
import { dayAndTime, hoursText } from "@/lib/stats";
import { everyShop, templates } from "../data";

type Asked = {
  id: string; code: string; link_version: number; location_id: number; phone: string; customer_name: string; status: string; drop_at: string; pick_at: string;
  booking_bags: { tag: string | null; bag_sizes: { name: string } }[]; payments: { amount: number; method: string; status: string }[];
  events: { action: string; created_at: string; staff: { name: string } | null }[]; message_consent: boolean;
};
export type Ready = { step: string | null; messages: Template[] };

/** Every template with this booking's details filled in, and the step the customer is at. */
export async function ready(code: string, staff: Staff) {
  if (!/^[0-9A-F]{8}$/.test(code)) return null;
  const [[asked], all, written] = await Promise.all([
    db<Asked[]>(
      `bookings?code=eq.${code}&select=id,code,link_version,location_id,phone,customer_name,status,drop_at,pick_at,message_consent,booking_bags(tag,bag_sizes(name)),payments(amount,method,status),events(action,created_at,staff(name))`,
    ),
    everyShop(),
    templates(),
  ]);
  if (!asked) return null;
  const { owed } = await db<{ owed: number }>("rpc/booking_owed", { p_booking: asked.id });
  const shop = all.find((s) => s.id === asked.location_id)!;
  const step = stepOf(asked, Date.now());
  const facts: Facts = {
    name: asked.customer_name, code: asked.code, dropoff: dayAndTime(asked.drop_at), pickup: dayAndTime(asked.pick_at),
    bags: bagsText(asked.booking_bags.map((b) => ({ name: b.bag_sizes.name, tag: b.tag }))), paid: paidText(asked.payments.filter((p) => p.status === "paid")),
    owed: owed > 0 ? `KSh ${owed.toLocaleString("en-GB")}` : "", hours: hoursText(shop), address: shop.address, branch: branchOf(shop),
    ticket: `${siteUrl()}/booking/${linkToken(asked.id, asked.link_version)}`,
    // a receipt is signed by whoever took the bags in
    staff: (step === "stored" && asked.events.find((e) => e.action === "checked_in")?.staff?.name) || staff.name,
  };
  return { asked, step, messages: written.map((t) => ({ ...t, body: fill(t.body, facts) })) };
}
