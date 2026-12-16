export type Chat = {
  phone: string; name: string; code: string | null; body: string; incoming: boolean; status: string; at: string; last_in: string | null; unread: number;
};
export type Message = { id: number; body: string; incoming: boolean; status: string; created_at: string };

/** WhatsApp only allows free text for 24 hours after the customer's last message. */
export const canReply = (lastIn: string | null, now: number) => !!lastIn && now - Date.parse(lastIn) < 864e5;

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
