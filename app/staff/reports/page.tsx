import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { dayKey, lastDays } from "@/lib/stats";
import { Bars } from "../charts";
import { load, weekday } from "../data";
import Shell from "../shell";

export const metadata = { title: "Reports: Wekabag", robots: { index: false } };

export default async function Reports() {
  const staff = await requireStaff();
  const { now, rows, bagSizes } = await load();
  const owner = staff.role === "owner";
  const days = lastDays(now);
  const came = rows.filter((b) => (b.status === "stored" || b.status === "collected") && days.includes(dayKey(b.drop_at)));
  const made = days.map((d) => came.filter((b) => dayKey(b.drop_at) === d).length);
  const money = owner
    ? await db<{ amount: number; created_at: string; method: string }[]>(
        `payments?status=eq.paid&created_at=gte.${days[0]}T00:00:00%2B03:00&select=amount,created_at,method&limit=1000`,
      )
    : [];
  const takings = days.map((d) => money.filter((p) => dayKey(p.created_at) === d).reduce((n, p) => n + p.amount, 0));
  const counter = money.filter((p) => p.method === "location").reduce((n, p) => n + p.amount, 0);
  const total = takings.reduce((a, b) => a + b, 0);
  const sizeCounts = bagSizes.map((s) => came.flatMap((b) => b.booking_bags).filter((bag) => bag.bag_size_id === s.id).length);

  return (
    <Shell staff={staff} active="reports">
      <div className="page wide">
        <h1>Last 7 days</h1>
        {owner && (
          <div className="pair">
            <div className="card"><h2>Takings, KSh {total}</h2><Bars values={takings} labels={days.map(weekday)} mark={(i) => i === 6} label="Takings by day" /></div>
            <div className="card">
              <h2>How people paid</h2>
              <ul>
                <li><span>Online (test)</span><strong className="price">KSh {total - counter}</strong></li>
                <li><span>At the counter</span><strong className="price">KSh {counter}</strong></li>
              </ul>
            </div>
          </div>
        )}
        <div className="pair">
          <div className="card"><h2>Arrivals</h2><Bars values={made} labels={days.map(weekday)} mark={(i) => i === 6} label="Arrivals by day" /></div>
          <div className="card"><h2>Bags by size</h2><Bars values={sizeCounts} labels={bagSizes.map((s) => s.name)} label="Bags by size" /></div>
        </div>
        {owner ? (
          <a className="primary" href="/staff/reports/export" download>Download bookings (CSV)</a>
        ) : (
          <p className="muted">Money figures and downloads are for the owner.</p>
        )}
      </div>
    </Shell>
  );
}
