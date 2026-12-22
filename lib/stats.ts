// Dashboard sums. Pure, so they can be tested without a database.
export type Booking = {
  code: string; customer_name: string; status: string; drop_at: string; pick_at: string; total: number;
  message_consent: boolean; hold_expires_at: string; day_hours: number; late_read_at: string | null; booking_bags: { id: number; tag: string | null; bag_size_id: number; hourly_price: number; shelf_size_id?: number | null; status?: string }[];
  payments: { status: string; amount: number }[];
  locations?: { name: string }; // only in search results, which cover every shop
  phone?: string; source?: string; created_at?: string; location_id?: number; // staff pages only
};

// Nairobi is always UTC+3
const local = (at: string | number | Date) => new Date(new Date(at).getTime() + 3 * 36e5);
export const dayKey = (at: string | number | Date) => local(at).toISOString().slice(0, 10);
/** What a date and time field shows, and how a moment reads in a spreadsheet, always in Nairobi time. */
export const fieldTime = (at: string | number) => local(at).toISOString().slice(0, 16);
export const ksh = (amount: number) => `KSh ${amount.toLocaleString("en-GB")}`;
export const hourOf = (at: string | number | Date) => local(at).getUTCHours();

export type Opening = { opens_at: string; closes_at: string; closed_weekdays: number[] }; // weekdays count from Monday = 1
export const hoursText = (shop: Opening) => `${shop.opens_at.slice(0, 5)} to ${shop.closes_at.slice(0, 5)}`;
export const closedOn = (shop: Opening, at: number) => shop.closed_weekdays.includes(local(at).getUTCDay() || 7);
export function isOpen(shop: Opening, now: number) {
  const clock = local(now).toISOString().slice(11, 16);
  return !closedOn(shop, now) && clock >= shop.opens_at.slice(0, 5) && clock < shop.closes_at.slice(0, 5);
}
/** Each hour the shop is open on a normal day, such as 7 to 22. */
export const openHours = (shop: Opening) => {
  const first = Number(shop.opens_at.slice(0, 2)), last = Number(shop.closes_at.slice(0, 2));
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
};

/** A stored booking keeps only the bags still on a shelf: handed back or missing ones no longer take space. */
export const onShelf = <T extends { status: string; booking_bags: { status?: string }[] }>(rows: T[]): T[] =>
  rows.map((b) => (b.status === "stored" ? { ...b, booking_bags: b.booking_bags.filter((x) => x.status !== "released" && x.status !== "missing") } : b));

export type ShelfSize = { id: number; name: string; shelves: number };

/** Each size's own shelves: how many are used now and by which bags. A bag staff moved up counts on the shelf it sits on. */
export function shelfUse(stored: Booking[], sizes: ShelfSize[]) {
  return sizes.map((s) => {
    const bags = stored.flatMap((b) => b.booking_bags
      .filter((bag) => (bag.shelf_size_id ?? bag.bag_size_id) === s.id)
      .map((bag) => ({ code: b.code, name: b.customer_name, tag: bag.tag, moved: bag.shelf_size_id != null && bag.shelf_size_id !== bag.bag_size_id })));
    return { ...s, used: bags.length, left: Math.max(s.shelves - bags.length, 0), bags };
  });
}

/** "Small 7 free · Medium 2 free · Large full", leaving out sizes the shop has no shelves for. */
export const shelfText = (use: { name: string; shelves: number; left: number }[]) =>
  use.filter((s) => s.shelves > 0).map((s) => `${s.name} ${s.left ? `${s.left} free` : "full"}`).join(" · ");

/** The lowest tag numbers that are not on a bag in the shop. */
export function freeTags(used: (string | null)[], count: number) {
  const taken = new Set(used.map((t) => t?.toUpperCase()));
  const free: string[] = [];
  for (let n = 1; free.length < count; n++) if (!taken.has(`A${n}`)) free.push(`A${n}`);
  return free;
}

/** How this period compares with the one before. Nothing to say when there was nothing before. */
export function change(now: number, before: number) {
  if (!before) return "";
  const percent = Math.round(((now - before) / before) * 100);
  return percent === 0 ? "Same as the week before" : `${Math.abs(percent)}% ${percent > 0 ? "up" : "down"} on the week before`;
}

export const sceneFor = (hour: number) => (hour >= 6 && hour < 17 ? "day" : hour >= 17 && hour < 20 ? "evening" : "night");

export const paid = (b: Booking) => b.payments.reduce((sum, p) => sum + (p.status === "paid" ? p.amount : 0), 0);
/** What is still to pay, late hours included: the same sum as booking_owed in the database, which has the last word. */
export function owes(b: Booking, now: number) {
  if (b.status !== "confirmed" && b.status !== "stored") return 0;
  const over = now - Date.parse(b.pick_at);
  const hours = b.status === "stored" && over > 9e5 ? Math.ceil(over / 36e5) : 0; // 15 minutes' grace, then every started hour
  return Math.max(b.total + hours * b.booking_bags.reduce((n, bag) => n + bag.hourly_price, 0) - paid(b), 0);
}
export const unpaid = (b: Booking, now: number) => owes(b, now) > 0;
export const live = (b: Booking, now: number) =>
  b.status === "confirmed" || b.status === "stored" || (b.status === "held" && Date.parse(b.hold_expires_at) > now);
export const overdue = (b: Booking, now: number) => b.status === "stored" && Date.parse(b.pick_at) < now;

/** Booked, but more than an hour past the drop-off time. */
export const missed = (b: Booking, now: number) => b.status === "confirmed" && now - Date.parse(b.drop_at) > 36e5;
export const toRefund = (b: Booking) => b.payments.reduce((sum, p) => sum + (p.status === "refund_due" ? p.amount : 0), 0);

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

/** The next person due at the counter today, dropping off or picking up. Overdue bags and people who did not come are handled in Alerts. */
export function nextUp(open: Booking[], now: number) {
  return open
    .filter((b) => (b.status === "confirmed" && !missed(b, now)) || (b.status === "stored" && !overdue(b, now)))
    .map((booking) => ({ booking, at: booking.status === "stored" ? booking.pick_at : booking.drop_at }))
    .filter(({ at }) => dayKey(at) === dayKey(now))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
}

export function countdown(at: string, now: number) {
  const minutes = Math.round((Date.parse(at) - now) / 6e4);
  const size = Math.abs(minutes);
  const days = Math.floor(size / 1440);
  // past a day the minutes stop mattering: "1 day 4 h", then "31 days"
  const text = size < 60 ? `${size} min` : size < 1440 ? `${Math.floor(size / 60)} h ${size % 60} min`
    : days < 2 ? `1 day ${Math.floor((size % 1440) / 60)} h` : `${days} days`;
  return minutes >= 0 ? `in ${text}` : `${text} late`;
}

/** What each recorded event means, in words. */
export const words: Record<string, string> = {
  checked_in: "checked in",
  checked_out: "collected their bags",
  counter_payment: "paid at the counter",
  pay_at_location: "booked, paying at the shop",
  payment_paid: "paid online",
  payment_prompt: "was sent a payment prompt",
  payment_refund_due: "is owed a refund",
  cancelled: "had their booking cancelled",
  no_show: "did not arrive",
  came_after_all: "came after all",
  extended: "got more time",
  refunded: "got their money back",
  payment_reversed: "had a payment reversed",
  paid_too_late: "paid after their shelves were taken",
};
