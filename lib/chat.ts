export type Chat = {
  phone: string; name: string; code: string | null; body: string; incoming: boolean; status: string; at: string; last_in: string | null; unread: number;
};
export type Message = { id: number; body: string; incoming: boolean; status: string; created_at: string };

/** WhatsApp only allows free text for 24 hours after the customer's last message. */
export const canReply = (lastIn: string | null, now: number) => !!lastIn && now - Date.parse(lastIn) < 864e5;

type Thanks = {
  customer_name: string; code: string; pick: string; bags: { name: string; tag: string | null }[]; paid: { amount: number; method: string }[];
  ticket: string; hours: string; note: string; staff: string; shop: { name: string; city: string };
};
const methods: Record<string, string> = { location: "cash", mpesa: "M-Pesa", airtel: "Airtel Money", card: "card", online: "online" };

/** The thank-you message for a customer whose bags were just checked in. */
export function thanks(b: Thanks) {
  const total = b.paid.reduce((n, p) => n + p.amount, 0);
  const how = [...new Set(b.paid.map((p) => methods[p.method] ?? p.method))].join(" and ");
  const branch = b.shop.name.startsWith(b.shop.city) ? b.shop.name : `${b.shop.city} ${b.shop.name}`;
  return [
    `Hello ${b.customer_name}, your bags are safely checked in at Wekabag (demo).`,
    "",
    `Booking code: ${b.code}`,
    `Bags: ${b.bags.map((bag) => `${bag.name.toLowerCase()}${bag.tag ? ` (tag ${bag.tag})` : ""}`).join(", ")}`,
    `Pick-up: ${b.pick}`,
    ...(total ? [`Paid: KSh ${total.toLocaleString("en-GB")} (${how})`] : []),
    `Open: ${b.hours}`,
    `Your ticket: ${b.ticket}`,
    "",
    b.note,
    `${b.staff}, ${branch} branch, Wekabag`,
  ].join("\n");
}

/** A ticket's QR code holds a link. Only the booking code is taken from it, so a strange QR can never open another site. */
export const codeFrom = (text: string) => text.match(/\/staff\/b\/([0-9A-F]{8})$/i)?.[1].toUpperCase() ?? null;

const list = (x: unknown) => (Array.isArray(x) ? x : []);
/** Picks the new messages and delivery news for our own number out of a WhatsApp notice. Anything unexpected is skipped. */
export function readNotice(notice: unknown, ourNumber: string) {
  const received: { phone: string; name: string; body: string; id: string }[] = [];
  const news: { id: string; status: string }[] = [];
  for (const entry of list((notice as { entry?: unknown })?.entry)) for (const change of list(entry?.changes)) {
    const value = change?.value;
    if (change?.field !== "messages" || value?.metadata?.phone_number_id !== ourNumber) continue;
    for (const m of list(value.messages)) {
      if (typeof m?.id !== "string" || !/^[1-9]\d{7,14}$/.test(m.from)) continue;
      const text = typeof m.text?.body === "string" ? m.text.body.trim() : "";
      const contact = list(value.contacts).find((c) => c?.wa_id === m.from);
      received.push({
        phone: `+${m.from}`, name: String(contact?.profile?.name ?? ""), id: m.id,
        body: text || `(Sent something that can only be opened in WhatsApp: ${String(m.type ?? "unknown").slice(0, 20)})`,
      });
    }
    for (const s of list(value.statuses)) if (typeof s?.id === "string") news.push({ id: s.id, status: String(s.status) });
  }
  return { received, news };
}
