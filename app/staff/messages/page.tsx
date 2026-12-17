import { db, linkToken, siteUrl } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { thanks, type Chat } from "@/lib/chat";
import { dayAndTime, hoursText } from "@/lib/stats";
import { shops } from "../data";
import Shell from "../shell";
import Desk from "./desk";

export const metadata = { title: "Messages: Wekabag", robots: { index: false } };

type Asked = {
  id: string; code: string; link_version: number; location_id: number; phone: string; customer_name: string; status: string; pick_at: string;
  booking_bags: { tag: string | null; bag_sizes: { name: string } }[]; payments: { amount: number; method: string; status: string }[];
  events: { action: string; staff: { name: string } | null }[];
};

export default async function Messages({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const staff = await requireStaff();
  const code = String((await searchParams).b ?? "");
  const [chats, [asked], all] = await Promise.all([
    db<Chat[]>("rpc/inbox", {}),
    // "Message customer" on a booking opens that person's chat, even when it is still empty
    /^[0-9A-F]{8}$/.test(code) ? db<Asked[]>(
      `bookings?code=eq.${code}&message_consent=is.true&select=id,code,link_version,location_id,phone,customer_name,status,pick_at,booking_bags(tag,bag_sizes(name)),payments(amount,method,status),events(action,staff(name))`,
    ) : [],
    shops(),
  ]);
  const start = asked && (chats.find((c) => c.phone === asked.phone) ?? {
    phone: asked.phone, name: asked.customer_name, code, body: "", incoming: false, status: "", at: "", last_in: null, unread: 0,
  });
  const shop = asked && all.find((s) => s.id === asked.location_id)!;
  // bags just taken in: the thank-you note is ready to send, signed by whoever checked them in
  const draft = asked?.status === "stored" ? thanks({
    customer_name: asked.customer_name, code: asked.code, pick: dayAndTime(asked.pick_at), hours: hoursText(shop), note: shop.thanks_note, shop,
    bags: asked.booking_bags.map((b) => ({ name: b.bag_sizes.name, tag: b.tag })), paid: asked.payments.filter((p) => p.status === "paid"),
    ticket: `${siteUrl()}/booking/${linkToken(asked.id, asked.link_version)}`,
    staff: asked.events.find((e) => e.action === "checked_in")?.staff?.name ?? staff.name,
  }) : "";
  return <Shell staff={staff} active="messages"><Desk key={code} first={chats} start={start ?? null} draft={draft} /></Shell>;
}
