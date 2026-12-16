import Link from "next/link";
import { dayKey, overdue, paid, unpaid, type Booking } from "@/lib/stats";
import CountUp from "./count-up";

/** The day in six numbers. Each one opens its list of bookings. */
export default function Tiles({ open, stored, now }: { open: Booking[]; stored: Booking[]; now: number }) {
  const today = dayKey(now);
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  const late = stored.filter((b) => overdue(b, now)).length;
  const booked = open.filter((b) => b.status !== "held");
  const owing = booked.filter(unpaid).length;
  const paidAhead = booked.length ? Math.round((booked.filter((b) => paid(b) >= b.total).length / booked.length) * 100) : 0;
  const tiles: [string, number, string, string][] = [
    ["Stored", bags, bags === 1 ? "bag" : "bags", "stored"],
    ["Overdue", late, late === 1 ? "booking" : "bookings", "overdue"],
    ["Arriving", open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today).length, "today", "arriving"],
    ["Picking up", stored.filter((b) => !overdue(b, now) && dayKey(b.pick_at) === today).length, "today", "pickups"],
    ["Unpaid", owing, owing === 1 ? "booking" : "bookings", "unpaid"],
    ["Paid ahead", paidAhead, "%", "all"],
  ];
  return (
    <div className="tiles">
      {tiles.map(([name, value, unit, view]) => (
        <Link key={name} className={`card tile ${view}`} href={`/staff/bookings?view=${view}`}>
          <span className="muted">{name} ›</span>
          <span className="num"><CountUp value={value} /><small>{unit}</small></span>
        </Link>
      ))}
    </div>
  );
}
