import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { change, dayKey, lastDays, nextDays, spaceAhead, weekday } from "@/lib/stats";
import { Bars } from "../charts";
import { load, moneySince, sumOn } from "../data";
import Shell from "../shell";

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
          <h1>{shop.name}, last {count} days</h1>
          <nav className="filters" aria-label="Period">
            <Link href="/staff/reports" aria-current={count === 7 ? "page" : undefined}>7 days</Link>
            <Link href="/staff/reports?days=30" aria-current={count === 30 ? "page" : undefined}>30 days</Link>
          </nav>
        </div>
        <div className="pair">
          {owner && (
            <>
              <div className="card"><div className="head"><h2>Takings, KSh {total.toLocaleString("en-GB")}</h2>{moneyChange && <span className="muted">{moneyChange}</span>}</div><Bars values={takings} labels={labels} mark={last} goal={shop.daily_goal} label="Takings by day" /></div>
              <div className="card">
                <h2>How people paid</h2>
                <ul>
                  <li><span>M-Pesa, Airtel and card (test)</span><strong className="price">KSh {(total - counter).toLocaleString("en-GB")}</strong></li>
                  <li><span>Cash</span><strong className="price">KSh {counter.toLocaleString("en-GB")}</strong></li>
                </ul>
              </div>
            </>
          )}
          <div className="card"><div className="head"><h2>Arrivals, {came.length}</h2>{cameChange && <span className="muted">{cameChange}</span>}</div><Bars values={made} labels={labels} mark={last} label="Arrivals by day" /></div>
          <div className="card"><h2>Bags by size</h2><Bars values={sizeCounts} labels={bagSizes.map((s) => s.name)} label="Bags by size" /></div>
          <div className="card">
            <h2>Spaces booked, next 7 days</h2>
            <Bars values={ahead} labels={nextDays(now).map(weekday)} mark={(i) => ahead[i] >= shop.total_space * 0.8} label={`Spaces booked of ${shop.total_space}`} />
          </div>
          <div className="card">
            <h2>More</h2>
            <Link className="secondary" href="/staff/day">End of day summary</Link>
            {owner ? (
              <a className="primary" href="/staff/reports/export" download>Download bookings (CSV)</a>
            ) : (
              <p className="muted">Money figures and downloads are for the owner.</p>
            )}
          </div>
        </div>
      </div>
    </Shell>
  );
}
