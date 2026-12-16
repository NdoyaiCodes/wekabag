// Dashboard sums. Pure, so they can be tested without a database.
export type Booking = {
  code: string; customer_name: string; status: string; drop_at: string; pick_at: string; total: number;
  hold_expires_at: string; booking_bags: { id: number; tag: string | null; bag_size_id: number }[];
  payments: { status: string; amount: number }[];
};

// Nairobi is always UTC+3
const local = (at: string | number | Date) => new Date(new Date(at).getTime() + 3 * 36e5);
export const dayKey = (at: string | number | Date) => local(at).toISOString().slice(0, 10);
export const hourOf = (at: string | number | Date) => local(at).getUTCHours();
export const sceneFor = (hour: number) => (hour >= 6 && hour < 17 ? "day" : hour >= 17 && hour < 20 ? "evening" : "night");

export const paid = (b: Booking) => b.payments.reduce((sum, p) => sum + (p.status === "paid" ? p.amount : 0), 0);
export const unpaid = (b: Booking) => (b.status === "confirmed" || b.status === "stored") && paid(b) < b.total;
export const live = (b: Booking, now: number) =>
  b.status === "confirmed" || b.status === "stored" || (b.status === "held" && Date.parse(b.hold_expires_at) > now);
export const overdue = (b: Booking, now: number) => b.status === "stored" && Date.parse(b.pick_at) < now;

export const lastDays = (now: number, n = 7) => Array.from({ length: n }, (_, i) => dayKey(now - (n - 1 - i) * 864e5));
export const nextDays = (now: number, n = 7) => Array.from({ length: n }, (_, i) => dayKey(now + i * 864e5));

/** Spaces taken on each of the next 7 days; overdue bags still take up today. */
export function spaceAhead(rows: Booking[], space: Map<number, number>, now: number) {
  return nextDays(now).map((day, i) =>
    rows
      .filter((b) => live(b, now) && ((i === 0 && overdue(b, now)) || (dayKey(b.drop_at) <= day && dayKey(b.pick_at) >= day)))
      .reduce((sum, b) => sum + b.booking_bags.reduce((s, bag) => s + (space.get(bag.bag_size_id) ?? 1), 0), 0),
  );
}

/** A spreadsheet must never run a customer's text as a formula. */
export function csv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row.map((v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`).join(","),
    )
    .join("\r\n");
}
