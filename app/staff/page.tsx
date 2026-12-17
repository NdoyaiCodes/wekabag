import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cityOf } from "@/lib/cities";
import { skyChoices } from "@/lib/looks";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { countdown, dayKey, hourOf, hoursText, isOpen, lastDays, nextDays, nextUp, openHours, overdue, owes, roomFor, spaceAhead, time, unpaid, weekday } from "@/lib/stats";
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
import Tiles from "./tiles";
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
  const [{ now, rows, open, stored, used, space, bagSizes }, skies, events, money, jar, all] = await Promise.all([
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
  const free = Math.max(shop.total_space - used, 0);
  const hour = hourOf(now);
  const sky = skies.get(shop.id);
  const pinned = jar.get("sky")?.value;
  // the hour on this device, which may not be the shop's; the browser keeps the cookie up to date
  const zone = Number(jar.get("zone")?.value ?? -180);
  const deviceHour = new Date(now - (Math.abs(zone) <= 900 ? zone : -180) * 6e4).getUTCHours();
  const shown = pinned !== "live" && skyChoices.some(([key]) => key === pinned) ? (pinned as Sky) : sky?.sky ?? null;
  const openNow = isOpen(shop, now);
  const arrival = arrivals.find((b) => Date.parse(b.drop_at) > now);
  const next = nextUp(open, now);
  const [lateContact] = late.length
    ? await db<{ customer_name: string; phone: string; pick_at: string; message_consent: boolean }[]>(
        `bookings?code=eq.${late[0].code}&select=customer_name,phone,pick_at,message_consent`,
      )
    : [];

  const hours = openHours(shop);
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

  // shared by the phone layout (.dash) and the one-screen layout (.board)
  const tileCards = <Tiles open={open} stored={stored} now={now} />;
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
        <div className="head"><span>{roomFor(free, bagSizes)}</span><Link className="act" href="/staff/shop">Shelf map ›</Link></div>
        <Shelf stored={stored} space={space} total={shop.total_space} />
      </div>
    </article>
  );
  const moneyCard = (
    <div className="card money">
      <div className="head"><h2>{owner ? "Takings, KSh" : "Arrivals"}</h2><Link className="act" href="/staff/reports">Report ›</Link></div>
      <Bars values={owner ? takings : arrivalsByDay} labels={days.map(weekday)} mark={(i) => i === 6} goal={owner ? shop.daily_goal : null}
        label={owner ? "Takings in the last 7 days" : "Arrivals in the last 7 days"} />
    </div>
  );

  return (
    <Shell staff={staff} active="today">
      {lateContact && (
        <section className="latebar" aria-label="Late pick-ups">
          <p>
            <strong>{late.length} late {late.length === 1 ? "pick-up" : "pick-ups"}</strong>
            <span>{lateContact.customer_name}, {countdown(lateContact.pick_at, now)}{owes(late[0], now) > 0 && `, owes KSh ${owes(late[0], now).toLocaleString("en-GB")}`}</span>
          </p>
          <div>
            <Contact booking={lateContact} shop={shop} />
            <Link className="secondary" href={`/staff/b/${late[0].code}`}>Open</Link>
            {late.length > 1 && <Link className="secondary" href="/staff/bookings?view=overdue">See all {late.length}</Link>}
          </div>
        </section>
      )}
      <Hero initial={jar.get("scene")?.value ?? "auto"} still={jar.get("motion")?.value === "off"} hour={deviceHour} sky={jar.get("fx")?.value === "off" ? null : shown} wind={sky?.wind ?? 10} amount={shown === sky?.sky ? sky.amount : 2}
        places={all.map(({ id, city, name }) => ({ id, city, name }))} current={shop.id}>
        <div className="welcome">
          <p className="chips"><span>{shop.total_space} bag spaces</span><span>Open {hoursText(shop)}</span><span>{shop.name}</span></p>
          <h1>Welcome back, {staff.name}</h1>
          <p>{bags} {bags === 1 ? "bag is" : "bags are"} in storage. <span>{arrivals.length} {arrivals.length === 1 ? "booking" : "bookings"} still to arrive today.</span></p>
          <p className="quick">
            <Link className="primary" href="/staff/walk-in">New walk-in</Link>
            <Link className="act" href="/staff/ticket">Open a ticket</Link>
            <Link className="act" href="/staff/day">End of day</Link>
          </p>
        </div>
        <div className="status">
          <p className={openNow ? "live" : "live shut"}><span>Shop</span><b>{openNow ? "Open" : "Closed"}</b></p>
          <p><span>Free spaces</span><b><CountUp value={free} /></b></p>
          <Link href="/staff/bookings?view=arriving"><span>Next arrival</span><b>{arrival ? time(arrival.drop_at) : "None"}</b></Link>
          <Link href="/staff/bookings?view=overdue"><span>Overdue</span><b><CountUp value={late.length} /></b></Link>
          <p className="big"><span>{shop.city}{sky && (sky.measured ? `, measured ${time(sky.measured)}` : ", estimate")}</span><b>{sky ? `${sky.degrees}°C, ${sky.label}` : "Not available"}</b></p>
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
            <div className="head"><h2>Next customer</h2><Link className="act" href="/staff/plan">Day plan ›</Link></div>
            {next ? (
              <>
                <div>
                  <p className="num">{next.booking.customer_name}</p>
                  <p className="muted">
                    {next.booking.status === "stored" ? "Picking up" : "Dropping off"} {next.booking.booking_bags.length}{" "}
                    {next.booking.booking_bags.length === 1 ? "bag" : "bags"} at {time(next.at)},{" "}
                    <span className="count">{countdown(next.at, now)}</span>
                  </p>
                </div>
                <Link className="primary" href={`/staff/b/${next.booking.code}`}>
                  {unpaid(next.booking, now) ? "Take payment" : next.booking.status === "stored" ? "Hand over" : "Check in"}
                </Link>
              </>
            ) : <p className="muted">Nobody else is due today.</p>}
          </div>
          <div className="card activity">
            <div className="head"><h2>Live activity <span className="pulse" aria-hidden="true" /></h2><Link className="act" href="/staff/activity">See all ›</Link></div>
            <Feed events={events} now={now} />
          </div>
          <div className="card day">
            <div className="head"><h2>Today, hour by hour</h2><span className="muted">Faded means done</span></div>
            <Timeline rows={rows} now={now} shop={shop} />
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
                mark={(i) => hours[i] === hour} label="Bags arriving today by hour" />
            </div>
          </div>
        </div>
      </div>
    </Shell>
  );
}
