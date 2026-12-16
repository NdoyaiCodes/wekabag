import Link from "next/link";
import { time } from "@/lib/stats";

export type Event = { id: number; action: string; created_at: string; bookings: { code: string; customer_name: string } };

const words: Record<string, string> = {
  checked_in: "checked in",
  checked_out: "collected their bags",
  counter_payment: "paid at the counter",
  pay_at_location: "booked, paying at the shop",
  payment_paid: "paid online",
  payment_prompt: "was sent a payment prompt",
  payment_refund_due: "is owed a refund",
  payment_reversed: "had a payment reversed",
};

export default function Feed({ events, now }: { events: Event[]; now: number }) {
  if (events.length === 0) return <p className="muted">Nothing has happened yet.</p>;
  return (
    <ul className="feed">
      {events.map((e) => (
        <li key={e.id} className={now - Date.parse(e.created_at) < 120_000 ? "rowlink fresh" : "rowlink"}>
          <span><strong><Link href={`/staff/b/${e.bookings.code}`}>{e.bookings.customer_name}</Link></strong> {words[e.action] ?? e.action.replaceAll("_", " ")}</span>
          <span className="muted">{time(e.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}
