export type Chat = {
  phone: string; name: string; code: string | null; body: string; incoming: boolean; status: string; at: string; last_in: string | null; unread: number;
};
export type Message = { id: number; body: string; incoming: boolean; status: string; created_at: string };

/** WhatsApp only allows free text for 24 hours after the customer's last message. */
export const canReply = (lastIn: string | null, now: number) => !!lastIn && now - Date.parse(lastIn) < 864e5;

export type Template = { id: number; step: string; name: string; body: string; chosen: boolean };
/** The customer's journey, in order: the key, its short name and when that message fits. */
export const steps = [
  ["booked", "Booked", "Right after someone books."],
  ["arriving", "Drop-off", "From three hours before the bags are due."],
  ["stored", "Checked in", "When the bags are on the shelf."],
  ["partial", "Some collected", "Right after some of the bags are handed back."],
  ["pickup", "Pick-up", "From two hours before pick-up."],
  ["late", "Late", "When pick-up time has passed."],
  ["collected", "Collected", "After the bags are handed back."],
] as const;
/** Details that can be dropped into a message, and the button that adds each one. */
export const fields = {
  name: "Name", code: "Booking code", dropoff: "Drop-off", pickup: "Pick-up", bags: "Bags", paid: "Paid", owed: "Still to pay",
  hours: "Opening hours", address: "Address", branch: "Branch", ticket: "Ticket link", staff: "Your name",
};
export type Facts = Record<keyof typeof fields, string>;

/** Puts a booking's details into a message. A line whose detail is missing is left out. One pass, so a detail can never add another one. */
export const fill = (body: string, facts: Facts) =>
  body.split("\n")
    .filter((line) => ![...line.matchAll(/\{(\w+)\}/g)].some(([, key]) => facts[key as keyof Facts] === ""))
    .map((line) => line.replace(/\{(\w+)\}/g, (all, key) => (Object.hasOwn(facts, key) ? facts[key as keyof Facts] : all)))
    .join("\n").replace(/\n{3,}/g, "\n\n").trim();
/** The first {word} that is not a detail, such as a typing mistake. */
export const unknownField = (body: string) => [...body.matchAll(/\{([^{}]*)\}/g)].find(([, key]) => !Object.hasOwn(fields, key))?.[0];

/** Which message fits a booking now. Null when none does, such as after a cancellation. */
export function stepOf(b: { status: string; drop_at: string; pick_at: string; events: { action: string; created_at: string }[] }, now: number) {
  if (b.status === "confirmed") return Date.parse(b.drop_at) - now < 3 * 36e5 ? "arriving" : "booked";
  if (b.status === "collected") return "collected";
  if (b.status !== "stored") return null;
  if (b.events.some((e) => e.action === "partly_collected" && now - Date.parse(e.created_at) < 30 * 6e4)) return "partial";
  const left = Date.parse(b.pick_at) - now;
  const arrived = b.events.find((e) => e.action === "checked_in");
  const fresh = !!arrived && now - Date.parse(arrived.created_at) < 30 * 6e4; // a short stay still starts with the receipt
  return left < 0 ? "late" : left < 2 * 36e5 && !fresh ? "pickup" : "stored";
}

const methods: Record<string, string> = { location: "cash", mpesa: "M-Pesa", airtel: "Airtel Money", card: "card", online: "online" };
/** "KSh 1,200 (M-Pesa and cash)", or nothing when nothing was paid. */
export function paidText(payments: { amount: number; method: string }[]) {
  const total = payments.reduce((n, p) => n + p.amount, 0);
  return total ? `KSh ${total.toLocaleString("en-GB")} (${[...new Set(payments.map((p) => methods[p.method] ?? p.method))].join(" and ")})` : "";
}
export const bagsText = (bags: { name: string; tag: string | null }[]) =>
  bags.map((bag) => `${bag.name.toLowerCase()}${bag.tag ? ` (tag ${bag.tag})` : ""}`).join(", ");
export const branchOf = (shop: { name: string; city: string }) => (shop.name.startsWith(shop.city) ? shop.name : `${shop.city} ${shop.name}`);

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
