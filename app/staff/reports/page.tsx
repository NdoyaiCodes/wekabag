import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { change, dayKey, lastDays, nextDays, spaceAhead, weekday } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { Bars } from "../charts";
import { load, moneySince, sumOn } from "../data";
import Shell from "../shell";
import Sort from "../sort";

export const metadata = { title: "Reports: Wekabag", robots: { index: false } };

export default async function Reports({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const staff = await requireStaff();
  const { now, rows, bagSizes, space, shop } = await load(31);
  const owner = staff.role === "owner";
  const count = (await searchParams).days === "30" ? 30 : 7;
  const days = lastDays(now, count);
  const labels = days.map((d, i) => (count === 7 ? weekday(d) : (count - 1 - i) % 5 === 0 ? String(Number(d.slice(8))) : ""));
  const last = (i: number) => i === count - 1;
  const came = rows.filter((b) => (b.status === "stored" || b.status === "collected") && days.includes(dayKey(b.drop_at)));
  const made = days.map((d) => came.filter((b) => dayKey(b.drop_at) === d).length);
  // the week before, up to the same time of day, so half a day is never compared with a whole one
  const weekAgo = now - 7 * 864e5;
  const before = lastDays(weekAgo);
  const earlier = (at: string) => count === 7 && before.includes(dayKey(at)) && Date.parse(at) <= weekAgo;
  const all = owner ? await moneySince(count === 7 ? before[0] : days[0]) : [];
  const money = all.filter((p) => days.includes(dayKey(p.paid_at)));
  const takings = days.map((d) => sumOn(money, d));
  const counter = money.filter((p) => p.method === "location").reduce((n, p) => n + p.amount, 0);
  const total = takings.reduce((a, b) => a + b, 0);
  const moneyChange = change(total, all.filter((p) => earlier(p.paid_at)).reduce((n, p) => n + p.amount, 0));
  const cameChange = change(came.length, rows.filter((b) => (b.status === "stored" || b.status === "collected") && earlier(b.drop_at)).length);
  const sizeCounts = bagSizes.map((s) => came.flatMap((b) => b.booking_bags).filter((bag) => bag.bag_size_id === s.id).length);
  const ahead = spaceAhead(rows, space, now);

  return (
    <Shell staff={staff} active="reports">
      <div className="page wide">
        <div className="head">
          <h1><Decode>{`${shop.name}, last ${count} days`}</Decode></h1>
          <nav className="filters" aria-label="Period">
            <Link href="/staff/reports" aria-current={count === 7 ? "page" : undefined}>7 days</Link>
            <Link href="/staff/reports?days=30" aria-current={count === 30 ? "page" : undefined}>30 days</Link>
          </nav>
        </div>
        <Sort name="reports" className="pair" items={[
          owner && { id: "takings", label: "takings", node: (
            <div className="card"><div className="head"><h2>Takings, KSh <CountUp value={total} /></h2>{moneyChange && <span className="muted"><CountUp value={moneyChange} /></span>}</div><Bars values={takings} labels={labels} mark={last} goal={shop.daily_goal} label="Takings by day" /></div>
          ) },
          owner && { id: "paid", label: "how people paid", node: (
              <div className="card">
                <h2>How people paid</h2>
                <ul>
                  <li><span>M-Pesa, Airtel and card (test)</span><strong className="price">KSh <CountUp value={total - counter} /></strong></li>
                  <li><span>Cash</span><strong className="price">KSh <CountUp value={counter} /></strong></li>
                </ul>
              </div>
          ) },
          { id: "arrivals", label: "arrivals", node: (
            <div className="card"><div className="head"><h2>Arrivals, <CountUp value={came.length} /></h2>{cameChange && <span className="muted"><CountUp value={cameChange} /></span>}</div><Bars values={made} labels={labels} mark={last} label="Arrivals by day" /></div>
          ) },
          { id: "sizes", label: "bags by size", node: (
            <div className="card"><h2>Bags by size</h2><Bars values={sizeCounts} labels={bagSizes.map((s) => s.name)} label="Bags by size" /></div>
          ) },
          { id: "ahead", label: "spaces booked", node: (
          <div className="card">
            <h2>Spaces booked, next 7 days</h2>
            <Bars values={ahead} labels={nextDays(now).map(weekday)} mark={(i) => ahead[i] >= shop.total_space * 0.8} label={`Spaces booked of ${shop.total_space}`} />
          </div>
          ) },
          { id: "more", label: "more", node: (
          <div className="card">
            <h2>More</h2>
            <Link className="secondary" href="/staff/day">End of day summary</Link>
            {owner ? (
              <a className="primary" href="/staff/reports/export" download>Download bookings (CSV)</a>
            ) : (
              <p className="muted">Money figures and downloads are for the owner.</p>
            )}
          </div>
          ) },
        ]} />
      </div>
    </Shell>
  );
}
