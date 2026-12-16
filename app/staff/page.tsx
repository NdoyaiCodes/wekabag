import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { dayKey, hourOf, lastDays, overdue, paid, spaceAhead, unpaid } from "@/lib/stats";
import { db } from "@/lib/server";
import { Bars, Gauge } from "./charts";
import { load, time, weekday } from "./data";
import Hero from "./hero";
import List from "./list";
import Shelf from "./shelf";
import Shell from "./shell";

export const metadata = { title: "Today: Wekabag", robots: { index: false } };

export default async function Today({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff();
  const q = (await searchParams).q;
  if (q) redirect(`/staff/bookings?q=${encodeURIComponent(q)}`); // old links still work
  const { now, rows, open, stored, used, space, shop } = await load();
  const owner = staff.role === "owner";

  const today = dayKey(now);
  const arrivals = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today);
  const pickups = stored.filter((b) => !overdue(b, now) && dayKey(b.pick_at) === today);
  const late = stored.filter((b) => overdue(b, now));
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  const booked = open.filter((b) => b.status !== "held");
  const paidAhead = booked.length ? Math.round((booked.filter((b) => paid(b) >= b.total).length / booked.length) * 100) : 0;
  const owing = booked.filter(unpaid).length;
  const free = Math.max(shop.total_space - used, 0);
  const hour = hourOf(now);
  const openNow = hour >= 7 && hour < 22;
  const next = arrivals.find((b) => Date.parse(b.drop_at) > now);

  const hours = Array.from({ length: 16 }, (_, i) => i + 7);
  const byHour = hours.map((h) =>
    rows.filter((b) => b.status !== "expired" && b.status !== "cancelled" && dayKey(b.drop_at) === today && hourOf(b.drop_at) === h)
      .reduce((n, b) => n + b.booking_bags.length, 0),
  );
  const ahead = spaceAhead(rows, space, now);
  const days = lastDays(now);
  // shortcut: dated by when the payment record was made, not when it cleared
  const money = owner
    ? await db<{ amount: number; created_at: string }[]>(
        `payments?status=eq.paid&created_at=gte.${days[0]}T00:00:00%2B03:00&select=amount,created_at&limit=1000`,
      )
    : [];
  const takings = days.map((d) => money.filter((p) => dayKey(p.created_at) === d).reduce((n, p) => n + p.amount, 0));
  const arrivalsByDay = days.map((d) =>
    rows.filter((b) => (b.status === "stored" || b.status === "collected") && dayKey(b.drop_at) === d).length,
  );

  const tiles: [string, number | string, string, string][] = [
    ["Stored", bags, bags === 1 ? "bag" : "bags", "stored"],
    ["Overdue", late.length, late.length === 1 ? "booking" : "bookings", "overdue"],
    ["Arriving", arrivals.length, "today", "arriving"],
    ["Picking up", pickups.length, "today", "pickups"],
    ["Unpaid", owing, owing === 1 ? "booking" : "bookings", "unpaid"],
    ["Paid ahead", paidAhead, "%", "all"],
  ];

  return (
    <Shell staff={staff} active="today">
      <Hero initial={(await cookies()).get("scene")?.value ?? "auto"} hour={hour}>
        <div className="welcome">
          <p className="chips"><span>{shop.total_space} bag spaces</span><span>Open 07:00 to 22:00</span><span>{shop.name}</span></p>
          <h1>Welcome back, {staff.name}</h1>
          <p>{bags} {bags === 1 ? "bag is" : "bags are"} in storage. {arrivals.length} {arrivals.length === 1 ? "booking" : "bookings"} still to arrive today.</p>
          <p className="quick"><Link className="primary" href="/staff/walk-in">New walk-in</Link><Link className="act" href="/staff/ticket">Open a ticket</Link></p>
        </div>
        <div className="status">
          <p className="live">{openNow ? "Shop open" : "Shop closed"}</p>
          <p><span>Free spaces</span><b>{free}</b></p>
          <Link href="/staff/bookings?view=arriving"><span>Next arrival</span><b>{next ? time(next.drop_at) : "None"}</b></Link>
          <Link href="/staff/bookings?view=overdue"><span>Overdue</span><b>{late.length}</b></Link>
        </div>
      </Hero>

      <div className="dash">
        <div className="col">
          <Link className="card target" href="/staff/shop">
            <span><span className="muted">Space used</span><span className="num">{used}<small>/ {shop.total_space}</small></span></span>
            <Gauge percent={Math.round((used / shop.total_space) * 100)} label={`${used} of ${shop.total_space} spaces used`} />
          </Link>
          <div className="tiles">
            {tiles.map(([name, value, unit, view]) => (
              <Link key={name} className="card tile" href={`/staff/bookings?view=${view}`}>
                <span className="muted">{name} ›</span>
                <span className="num">{value}<small>{unit}</small></span>
              </Link>
            ))}
          </div>
        </div>

        <article className="card photo">
          <div className="head"><h2 className="num">{shop.name}</h2><Link className="act" href="/staff/shop#sizes">Bag sizes ›</Link></div>
          <div>
            <div className="head"><span>Shelf spaces</span><Link className="act" href="/staff/shop">Shelf map ›</Link></div>
            <Shelf stored={stored} space={space} total={shop.total_space} />
          </div>
        </article>

        <div className="col">
          <div className="card">
            <div className="head"><h2>Up next</h2><Link className="act" href="/staff/bookings?view=arriving">All ›</Link></div>
            <List rows={[...late, ...arrivals, ...pickups].slice(0, 3)} empty="Nothing more today." />
          </div>
          <div className="card">
            <div className="head">
              <h2>{owner ? "Takings, KSh" : "Arrivals"}</h2><Link className="act" href="/staff/reports">Report ›</Link>
            </div>
            <Bars values={owner ? takings : arrivalsByDay} labels={days.map(weekday)} mark={(i) => i === 6}
              label={owner ? "Takings in the last 7 days" : "Arrivals in the last 7 days"} />
          </div>
        </div>

        <div className="col">
          <div className="card">
            <div className="head"><h2>Spaces booked</h2><span className="muted">next 7 days</span></div>
            <Bars values={ahead} labels={[0, 1, 2, 3, 4, 5, 6].map((i) => weekday(dayKey(now + i * 864e5)))}
              mark={(i) => ahead[i] >= shop.total_space * 0.8 || i === 0} label="Spaces booked over the next 7 days" />
          </div>
          <div className="card">
            <div className="head"><h2>Bags by hour</h2><span className="muted">arriving today</span></div>
            <Bars values={byHour} labels={hours.map((h) => (h % 3 === 1 ? String(h).padStart(2, "0") : ""))}
              mark={(i) => hours[i] === hour} label="Bags arriving today by hour from 07:00" />
          </div>
        </div>
      </div>
    </Shell>
  );
}
