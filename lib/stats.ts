// Dashboard sums. Pure, so they can be tested without a database.
export type Booking = {
  code: string; customer_name: string; status: string; drop_at: string; pick_at: string; total: number;
  hold_expires_at: string; booking_bags: { id: number; tag: string | null; bag_size_id: number; hourly_price: number }[];
  payments: { status: string; amount: number }[];
  locations?: { name: string }; // only in search results, which cover every shop
};

// Nairobi is always UTC+3
const local = (at: string | number | Date) => new Date(new Date(at).getTime() + 3 * 36e5);
export const dayKey = (at: string | number | Date) => local(at).toISOString().slice(0, 10);
export const hourOf = (at: string | number | Date) => local(at).getUTCHours();
export const sceneFor = (hour: number) => (hour >= 6 && hour < 17 ? "day" : hour >= 17 && hour < 20 ? "evening" : "night");

export const paid = (b: Booking) => b.payments.reduce((sum, p) => sum + (p.status === "paid" ? p.amount : 0), 0);
/** What is still to pay, late hours included: the same sum as booking_owed in the database, which has the last word. */
export function owes(b: Booking, now: number) {
  if (b.status !== "confirmed" && b.status !== "stored") return 0;
  const over = now - Date.parse(b.pick_at);
  const hours = b.status === "stored" && over > 36e5 ? Math.ceil(over / 36e5) : 0;
  return Math.max(b.total + hours * b.booking_bags.reduce((n, bag) => n + bag.hourly_price, 0) - paid(b), 0);
}
export const unpaid = (b: Booking, now: number) => owes(b, now) > 0;
export const live = (b: Booking, now: number) =>
  b.status === "confirmed" || b.status === "stored" || (b.status === "held" && Date.parse(b.hold_expires_at) > now);
export const overdue = (b: Booking, now: number) => b.status === "stored" && Date.parse(b.pick_at) < now;

/** Still to be collected today, whether or not the bags are here yet. */
export const pickingUp = (b: Booking, now: number) =>
  (b.status === "confirmed" || b.status === "stored") && Date.parse(b.pick_at) >= now && dayKey(b.pick_at) === dayKey(now);
/** Late bags first, then whoever is due next, then finished bookings from the newest. */
export function inOrder(rows: Booking[], now: number) {
  const due = (b: Booking) => Date.parse(b.status === "stored" ? b.pick_at : b.drop_at);
  return [
    ...rows.filter((b) => live(b, now)).sort((a, b) => Number(overdue(b, now)) - Number(overdue(a, now)) || due(a) - due(b)),
    ...rows.filter((b) => !live(b, now)).sort((a, b) => Date.parse(b.drop_at) - Date.parse(a.drop_at)),
  ];
}

export const lastDays = (now: number, n = 7) => Array.from({ length: n }, (_, i) => dayKey(now - (n - 1 - i) * 864e5));
export const nextDays = (now: number, n = 7) => Array.from({ length: n }, (_, i) => dayKey(now + i * 864e5));

/** Spaces taken at the busiest moment of each of the next 7 days. Overdue bags still take up today. */
export function spaceAhead(rows: Booking[], space: Map<number, number>, now: number) {
  const here = rows.filter((b) => live(b, now)).map((b) => ({
    from: Date.parse(b.drop_at), to: overdue(b, now) ? Infinity : Date.parse(b.pick_at), late: overdue(b, now),
    spaces: b.booking_bags.reduce((s, bag) => s + (space.get(bag.bag_size_id) ?? 1), 0),
  }));
  return nextDays(now).map((day, i) => {
    const start = i === 0 ? now : Date.parse(`${day}T00:00:00+03:00`);
    const moments = [start, ...here.map((b) => b.from).filter((t) => t > start && dayKey(t) === day)]; // it only fills up when someone arrives
    return Math.max(...moments.map((t) => here.reduce((n, b) => n + (b.from <= t && b.to > t && (i === 0 || !b.late) ? b.spaces : 0), 0)));
  });
}

/** A spreadsheet must never run a customer's text as a formula. */
export function csv(rows: (string | number)[][]) {
  return rows
    .map((row) =>
      row.map((v) => `"${String(v).replace(/^[=+\-@\t\r]/, "'$&").replaceAll('"', '""')}"`).join(","),
    )
    .join("\r\n");
}

const nairobi = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "Africa/Nairobi" });
  return (iso: string) => format.format(new Date(iso));
};
export const time = nairobi({ timeStyle: "short" });
export const dayAndTime = nairobi({ day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
export const weekday = (key: string) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" }).format(new Date(`${key}T00:00Z`));

/** The next person due at the counter today, dropping off or picking up. Overdue bags are handled separately. */
export function nextUp(open: Booking[], now: number) {
  return open
    .filter((b) => b.status === "confirmed" || (b.status === "stored" && !overdue(b, now)))
    .map((booking) => ({ booking, at: booking.status === "stored" ? booking.pick_at : booking.drop_at }))
    .filter(({ at }) => dayKey(at) === dayKey(now))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
}

export function countdown(at: string, now: number) {
  const minutes = Math.round((Date.parse(at) - now) / 6e4);
  const size = Math.abs(minutes);
  const text = size < 60 ? `${size} min` : `${Math.floor(size / 60)} h ${size % 60} min`;
  return minutes >= 0 ? `in ${text}` : `${text} late`;
}

/** Opens WhatsApp on the staff member's own device with the words filled in; they press send. */
export const reminderLink = (b: { customer_name: string; phone: string; pick_at: string }) =>
  `https://wa.me/${b.phone.replace(/\D/g, "")}?text=${encodeURIComponent(
    `Hello ${b.customer_name}, this is Wekabag (demo). Your bags were due for pick-up on ${dayAndTime(b.pick_at)}. We are open 07:00 to 22:00. A late charge may apply.`,
  )}`;

/** What each recorded event means, in words. */
export const words: Record<string, string> = {
  checked_in: "checked in",
  checked_out: "collected their bags",
  counter_payment: "paid at the counter",
  pay_at_location: "booked, paying at the shop",
  payment_paid: "paid online",
  payment_prompt: "was sent a payment prompt",
  payment_refund_due: "is owed a refund",
  payment_reversed: "had a payment reversed",
};
