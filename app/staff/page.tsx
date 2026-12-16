import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cityOf } from "@/lib/cities";
import { skyChoices } from "@/lib/looks";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { countdown, dayKey, hourOf, lastDays, nextDays, nextUp, overdue, paid, spaceAhead, time, unpaid, weekday } from "@/lib/stats";
import { weather, type Sky } from "@/lib/weather";
import { Bars, Gauge } from "./charts";
import CountUp from "./count-up";
import { currentShop, load, moneySince, shops, sumOn } from "./data";
import { Contact } from "./details";
import Feed, { type Event } from "./feed";
import Hero from "./hero";
import List from "./list";
import Shelf from "./shelf";
import Shell from "./shell";
import Timeline from "./timeline";

export const metadata = { title: "Today: Wekabag", robots: { index: false } };

export default async function Today({ searchParams }: { searchParams: Promise<{ q?: string; b?: string }> }) {
  const staff = await requireStaff();
  const { q, b: chosen } = await searchParams;
  if (chosen) redirect(`/staff/b/${encodeURIComponent(chosen)}`);
  if (q) redirect(`/staff/bookings?q=${encodeURIComponent(q)}`); // old links still work
  const owner = staff.role === "owner";
  const days = lastDays(Date.now());
  const shop = await currentShop();
  const [{ now, rows, open, stored, used, space }, skies, events, money, jar, all] = await Promise.all([
    load(),
    shops().then(weather),
    db<Event[]>(`events?select=id,action,created_at,bookings!inner(code,customer_name)&bookings.location_id=eq.${shop.id}&created_at=lte.${new Date().toISOString()}&order=created_at.desc,id.desc&limit=40`),
    owner ? moneySince(days[0]) : [],
    cookies(),
    shops(),
  ]);

  const today = dayKey(now);
  const arrivals = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today);
  const pickups = stored.filter((b) => !overdue(b, now) && dayKey(b.pick_at) === today);
  const late = stored.filter((b) => overdue(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at));
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  const booked = open.filter((b) => b.status !== "held");
  const paidAhead = booked.length ? Math.round((booked.filter((b) => paid(b) >= b.total).length / booked.length) * 100) : 0;
  const owing = booked.filter(unpaid).length;
  const free = Math.max(shop.total_space - used, 0);
  const hour = hourOf(now);
  const sky = skies.get(shop.id);
  const pinned = jar.get("sky")?.value;
  const shown = pinned !== "live" && skyChoices.some(([key]) => key === pinned) ? (pinned as Sky) : sky?.sky ?? "clear";
  const openNow = hour >= 7 && hour < 22;
  const arrival = arrivals.find((b) => Date.parse(b.drop_at) > now);
  const next = nextUp(open, now);
  const [lateContact] = late.length
    ? await db<{ customer_name: string; phone: string; pick_at: string; message_consent: boolean }[]>(
        `bookings?code=eq.${late[0].code}&select=customer_name,phone,pick_at,message_consent`,
      )
    : [];

  const hours = Array.from({ length: 16 }, (_, i) => i + 7);
  const byHour = hours.map((h) =>
    rows.filter((b) => b.status !== "expired" && b.status !== "cancelled" && dayKey(b.drop_at) === today && hourOf(b.drop_at) === h)
      .reduce((n, b) => n + b.booking_bags.length, 0),
  );
  const ahead = spaceAhead(rows, space, now);
  const aheadDays = nextDays(now).map(weekday);
  const peak = ahead.indexOf(Math.max(...ahead));
  const peakPercent = Math.round((ahead[peak] / shop.total_space) * 100);
  const takings = days.map((d) => sumOn(money, d));
  const arrivalsByDay = days.map((d) =>
    rows.filter((b) => (b.status === "stored" || b.status === "collected") && dayKey(b.drop_at) === d).length,
  );
  const taken = takings[6];

  const tiles: [string, number, string, string][] = [
    ["Stored", bags, bags === 1 ? "bag" : "bags", "stored"],
    ["Overdue", late.length, late.length === 1 ? "booking" : "bookings", "overdue"],
    ["Arriving", arrivals.length, "today", "arriving"],
    ["Picking up", pickups.length, "today", "pickups"],
    ["Unpaid", owing, owing === 1 ? "booking" : "bookings", "unpaid"],
    ["Paid ahead", paidAhead, "%", "all"],
  ];

  // shared by the phone layout (.dash) and the one-screen layout (.board)
  const tileCards = (
    <div className="tiles">
      {tiles.map(([name, value, unit, view]) => (
        <Link key={name} className="card tile" href={`/staff/bookings?view=${view}`}>
          <span className="muted">{name} ›</span>
          <span className="num"><CountUp value={value} /><small>{unit}</small></span>
        </Link>
      ))}
    </div>
  );
  const spaceDial = (
    <Link className="card target" href="/staff/shop">
      <span><span className="muted">Space used</span><span className="num"><CountUp value={used} /><small>/ {shop.total_space}</small></span></span>
      <Gauge percent={Math.round((used / shop.total_space) * 100)} label={`${used} of ${shop.total_space} spaces used`} />
    </Link>
  );
  const photo = (
    <article className="card photo" style={{ "--photo": `url(/photos/${cityOf(shop.city).card}.jpg)` } as React.CSSProperties}>
      <div className="head"><h2 className="num">{shop.name}</h2><Link className="act" href="/staff/shop#sizes">Bag sizes ›</Link></div>
      <div>
        <div className="head"><span>Shelf spaces</span><Link className="act" href="/staff/shop">Shelf map ›</Link></div>
        <Shelf stored={stored} space={space} total={shop.total_space} />
      </div>
    </article>
  );
  const moneyCard = (
    <div className="card money">
      <div className="head"><h2>{owner ? "Takings, KSh" : "Arrivals"}</h2><Link className="act" href="/staff/reports">Report ›</Link></div>
      <Bars values={owner ? takings : arrivalsByDay} labels={days.map(weekday)} mark={(i) => i === 6}
        label={owner ? "Takings in the last 7 days" : "Arrivals in the last 7 days"} />
    </div>
  );

  return (
    <Shell staff={staff} active="today">
      <Hero initial={jar.get("scene")?.value ?? "auto"} still={jar.get("motion")?.value === "off"} hour={hour} sky={jar.get("fx")?.value === "off" ? null : shown} wind={sky?.wind ?? 10}
        places={all.map(({ id, city, name }) => ({ id, city, name }))} current={shop.id}>
        <div className="welcome">
          <p className="chips"><span>{shop.total_space} bag spaces</span><span>Open 07:00 to 22:00</span><span>{shop.name}</span></p>
          <h1>Welcome back, {staff.name}</h1>
          <p>{bags} {bags === 1 ? "bag is" : "bags are"} in storage. <span>{arrivals.length} {arrivals.length === 1 ? "booking" : "bookings"} still to arrive today.</span></p>
          <p className="quick">
            <Link className="primary" href="/staff/walk-in">New walk-in</Link>
            <Link className="act" href="/staff/ticket">Open a ticket</Link>
            <Link className="act" href="/staff/day">End of day</Link>
          </p>
        </div>
        <div className="status">
          <p className="live"><span>Shop</span><b>{openNow ? "Open" : "Closed"}</b></p>
          <p><span>Free spaces</span><b><CountUp value={free} /></b></p>
          <Link href="/staff/bookings?view=arriving"><span>Next arrival</span><b>{arrival ? time(arrival.drop_at) : "None"}</b></Link>
          <Link href="/staff/bookings?view=overdue"><span>Overdue</span><b><CountUp value={late.length} /></b></Link>
          <p className="big"><span>{shop.city}</span><b>{sky ? `${sky.degrees}°C, ${sky.label}` : "Not available"}</b></p>
          <Link className={peakPercent >= 80 ? "big warn" : "big"} href="/staff/reports">
            <span>{peakPercent >= 80 ? "Busy ahead" : "Busiest day"}</span><b>{aheadDays[peak]}, {peakPercent}% full</b>
          </Link>
        </div>
      </Hero>

      <div className="panellinks">
        <div className="board">
          <div className="nums">
            {owner ? (
              <Link className="card target" href="/staff/day">
                <span>
                  <span className="muted">Today&apos;s takings</span>
                  <span className="num"><CountUp value={taken} /><small>KSh</small></span>
                  <span className="muted">{shop.daily_goal ? `Goal ${shop.daily_goal.toLocaleString("en-GB")}` : "Set a daily goal ›"}</span>
                </span>
                {shop.daily_goal && <Gauge percent={Math.round((taken / shop.daily_goal) * 100)} label={`${Math.round((taken / shop.daily_goal) * 100)} percent of today's goal`} />}
              </Link>
            ) : spaceDial}
            {tileCards}
          </div>
          {photo}
          <div className="card next">
            <div className="head"><h2>Next customer</h2>{next && <span className="count">{countdown(next.at, now)}</span>}</div>
            {next ? (
              <>
                <div>
                  <p className="num">{next.booking.customer_name}</p>
                  <p className="muted">
                    {next.booking.status === "stored" ? "Picking up" : "Dropping off"} {next.booking.booking_bags.length}{" "}
                    {next.booking.booking_bags.length === 1 ? "bag" : "bags"} at {time(next.at)}
                  </p>
                </div>
                <Link className="primary" href={`/staff/b/${next.booking.code}`}>
                  {unpaid(next.booking) ? "Take payment" : next.booking.status === "stored" ? "Hand over" : "Check in"}
                </Link>
              </>
            ) : <p className="muted">Nobody else is due today.</p>}
            {lateContact && (
              <div className="late">
                <span><strong><Link href={`/staff/b/${late[0].code}`}>{lateContact.customer_name}</Link></strong><span className="muted">{countdown(lateContact.pick_at, now)}</span></span>
                <Contact booking={lateContact} />
              </div>
            )}
          </div>
          <div className="card activity">
            <div className="head"><h2>Live activity <span className="pulse" aria-hidden="true" /></h2><Link className="act" href="/staff/activity">See all ›</Link></div>
            <Feed events={events} now={now} />
          </div>
          <div className="card day">
            <div className="head"><h2>Today, hour by hour</h2><span className="muted">Faded means done</span></div>
            <Timeline rows={rows} now={now} />
          </div>
          {moneyCard}
        </div>

        <div className="dash">
          <div className="col">{spaceDial}{tileCards}</div>
          {photo}
          <div className="col">
            <div className="card">
              <div className="head"><h2>Up next</h2><Link className="act" href="/staff/bookings?view=arriving">All ›</Link></div>
              <List rows={[...late, ...arrivals, ...pickups].slice(0, 3)} empty="Nothing more today." />
            </div>
            {moneyCard}
          </div>
          <div className="col">
            <div className="card">
              <div className="head"><h2>Live activity <span className="pulse" aria-hidden="true" /></h2><Link className="act" href="/staff/activity">See all ›</Link></div>
              <Feed events={events.slice(0, 3)} now={now} />
            </div>
            <div className="card">
              <div className="head"><h2>Spaces booked</h2><span className="muted">next 7 days</span></div>
              <Bars values={ahead} labels={aheadDays} mark={(i) => ahead[i] >= shop.total_space * 0.8 || i === 0} label="Spaces booked over the next 7 days" />
            </div>
            <div className="card">
              <div className="head"><h2>Bags by hour</h2><span className="muted">arriving today</span></div>
              <Bars values={byHour} labels={hours.map((h) => (h % 3 === 1 ? String(h).padStart(2, "0") : ""))}
                mark={(i) => hours[i] === hour} label="Bags arriving today by hour from 07:00" />
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
