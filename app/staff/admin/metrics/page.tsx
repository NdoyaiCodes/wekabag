import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import Shell from "../../shell";

export const metadata = { title: "How numbers are worked out: Wekabag", robots: { index: false } };

// Written to match lib/stats.ts and app/staff/overview.tsx; change both together.
const metrics: [string, string][] = [
  ["Today's takings", "Every payment marked paid with a paid time today (Nairobi time), at every shop. A payment that is later refunded drops out of the total."],
  ["Takings, last 30 days", "The same sum for each of the last 30 days. “Last 7 days” compares the newest 7 days with the 7 before."],
  ["Total bags stored", "Bags on bookings that are checked in, not counting bags already handed back or marked missing."],
  ["Today's bookings", "Bookings made today, not counting expired ones or holds that ran out before payment. “Online” is every booking not made at the counter."],
  ["Free space", "Each shop's total space minus the space its checked-in bags take. A bag takes the space set for its size."],
  ["Free shelves for a time", "For each size, its shelves minus the most bags of that size in the shop at any single moment of that time."],
  ["Overdue pick-up", "A checked-in booking whose pick-up time has passed."],
  ["Did not arrive", "A paid booking more than an hour past its drop-off time with no bags checked in."],
  ["Refund owed", "Payments marked refund due: for example a cancellation more than an hour before drop-off."],
  ["Cash difference", "The newest cash count of the day at a shop, when what was counted is not what the system expected."],
  ["Needs you", "Overdue pick-ups + refunds owed + cash differences + open critical incidents."],
  ["Still to pay", "The booking total plus hourly prices for each started hour past pick-up, minus payments marked paid. The database works this out and has the last word."],
];

export default async function Metrics() {
  const staff = await requireStaff();
  if (staff.role !== "owner") notFound();
  return (
    <Shell staff={staff} active="admin">
      <div className="page">
        <div className="head"><h1>How each number is worked out</h1><Link href="/staff/admin">Back to Admin</Link></div>
        <section className="card">
          <dl className="metrics">
            {metrics.map(([name, how]) => <div key={name}><dt>{name}</dt><dd>{how}</dd></div>)}
          </dl>
        </section>
      </div>
    </Shell>
  );
}
