// The staff desk: what is happening at this counter today, and the next thing to do.
import Link from "next/link";
import { db } from "@/lib/server";
import { countdown, dayKey, ksh, missed, nextUp, overdue, owes, paid, shelfText, shelfUse, time, type Booking } from "@/lib/stats";
import Icon from "../icons";
import CountUp from "./count-up";
import { currentShop, load, type Size } from "./data";
import Feed, { type Event } from "./feed";
import Queue, { type Row } from "./queue";

/** "2 × Medium" or "1 Large, 1 Small". */
export function bagsText(b: Booking, sizes: Size[]) {
  const counts = new Map<string, number>();
  for (const bag of b.booking_bags) {
    const name = sizes.find((s) => s.id === bag.bag_size_id)?.name ?? "Bag";
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const parts = [...counts];
  return parts.length === 1 ? `${parts[0][1]} × ${parts[0][0]}` : parts.map(([name, n]) => `${n} ${name}`).join(", ");
}

export default async function Counter() {
  const shop = await currentShop();
  const [{ now, rows, open, stored, used, bagSizes }, events] = await Promise.all([
    load(),
    db<Event[]>(`events?select=id,action,created_at,bookings!inner(code,customer_name)&bookings.location_id=eq.${shop.id}&created_at=lte.${new Date().toISOString()}&order=created_at.desc,id.desc&limit=20`),
  ]);
  const today = dayKey(now);
  const free = Math.max(shop.total_space - used, 0);
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  const late = stored.filter((b) => overdue(b, now));
  const next = nextUp(open, now);
  const by = (at: string) => (a: Booking, b: Booking) => Date.parse(a[at as "drop_at"]) - Date.parse(b[at as "drop_at"]);

  const row = (b: Booking, group: Row["group"]): Row => {
    const owed = owes(b, now);
    const at = group === "arriving" || group === "missed" ? b.drop_at : b.pick_at;
    const base = { code: b.code, name: b.customer_name, phone: b.phone ?? "", time: time(at), bags: bagsText(b, bagSizes), group };
    if (group === "arriving") return { ...base, sub: owed ? "pays at the shop" : "paid ahead", chip: owed ? `Owes ${ksh(owed)}` : `Paid · ${ksh(paid(b))}`, tone: owed ? "warn" : "ok", action: owed ? "Take payment" : "Check in & tag" };
    if (group === "overdue") return { ...base, sub: `was due ${time(b.pick_at)}`, chip: countdown(b.pick_at, now), tone: "bad", action: b.phone ? "Call customer" : "Hand over", call: !!b.phone };
    if (group === "storage") return { ...base, sub: `pick-up at ${time(b.pick_at)}`, chip: owed ? `Owes ${ksh(owed)}` : "In storage", tone: owed ? "warn" : "plain", action: "Manage" };
    if (group === "missed") return { ...base, sub: `was due ${time(b.drop_at)}`, chip: "Did not arrive", tone: "plain", action: "Open" };
    return { ...base, sub: "collected", chip: "Collected", tone: "done", action: null, note: `Paid ${ksh(paid(b))}` };
  };
  const queue: Row[] = [
    ...late.sort(by("pick_at")).map((b) => row(b, "overdue")),
    ...open.filter((b) => b.status === "confirmed" && !missed(b, now) && dayKey(b.drop_at) === today).sort(by("drop_at")).map((b) => row(b, "arriving")),
    ...stored.filter((b) => !overdue(b, now)).sort(by("pick_at")).map((b) => row(b, "storage")),
    ...open.filter((b) => b.status === "confirmed" && missed(b, now) && dayKey(b.drop_at) === today).map((b) => row(b, "missed")),
    ...rows.filter((b) => b.status === "collected" && dayKey(b.pick_at) === today).sort(by("pick_at")).reverse().map((b) => row(b, "collected")),
  ];

  const nb = next?.booking;
  const nextOwes = nb ? owes(nb, now) : 0;
  const shelves = shelfUse(stored, bagSizes).filter((s) => s.shelves > 0);
  const tight = (s: { left: number; shelves: number }) => (s.left === 0 ? "full" : s.left <= 2 ? "low" : "");

  const lateFirst = late.sort(by("pick_at"))[0];
  const leavingToday = stored.filter((b) => dayKey(b.pick_at) === today).length;
  const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();
  const hoursOf = (b: Booking) => Math.max(1, Math.ceil((Date.parse(b.pick_at) - Date.parse(b.drop_at)) / 36e5));

  return (
    <div className="counter">
      <h1 className="sr-only">Today at the counter</h1>
      <section className="strip" aria-label="Right now">
        <Link className={shelves.some((s) => s.left === 0) ? "stat warn" : "stat"} href="/staff/shop">
          <h2>Free shelves</h2>
          <p className="big"><CountUp value={free} /> <small>of {shop.total_space}</small></p>
          <ul className="sizebars" aria-label={shelfText(shelves)}>
            {shelves.map((s) => (
              <li key={s.id} className={tight(s)}>
                <span>{s.name[0]}</span><i style={{ "--w": `${(s.used / s.shelves) * 100}%` } as React.CSSProperties} /><b>{s.left || "full"}</b>
              </li>
            ))}
          </ul>
        </Link>
        <Link className="stat" href="/staff/bookings?view=stored"><h2>Bags in storage</h2><p className="big"><CountUp value={bags} /> <small>{bags === 1 ? "bag" : "bags"}</small></p><p>{stored.length} {stored.length === 1 ? "booking" : "bookings"} · {leavingToday} leaving today</p></Link>
        <Link className="stat" href="/staff/plan">
          <h2>Next customer</h2>
          <p className="big">{nb ? <CountUp value={time(next!.at)} /> : "—"}</p>
          <p>{nb ? `${nb.status === "stored" ? "Pick-up" : "Arriving"} ${countdown(next!.at, now)} · ${nb.customer_name.split(" ")[0]} · ${nb.booking_bags.length} ${nb.booking_bags.length === 1 ? "bag" : "bags"}` : "Nobody else is due today"}</p>
        </Link>
        <Link className={late.length ? "stat late" : "stat"} href="/staff/alerts">
          <h2>Late pick-ups</h2>
          <p className="big"><CountUp value={late.length} /> <small>late</small></p>
          <p>{lateFirst ? `${lateFirst.customer_name} · ${countdown(lateFirst.pick_at, now)}${lateFirst.phone ? " · call" : ""}` : "No late pick-ups"}</p>
        </Link>
        <div className="deskacts">
          <Link className="btn main" href="/staff/walk-in"><Icon name="plus" />New walk-in</Link>
          <Link className="btn" href="/staff/ticket"><Icon name="ticket" />Scan ticket</Link>
          <Link className="btn ghost" href="/staff/day">End of day</Link>
        </div>
      </section>

      <section className="panel queue" aria-label="Today's queue">
        <h2><i>01</i>Today&apos;s queue<span className="r">{queue.length} {queue.length === 1 ? "person" : "people"} today</span></h2>
        <Queue rows={queue} />
      </section>

      <aside className="side">
        <section className={nb ? "panel next on" : "panel next"} aria-label="Next at the counter">
          <h2><i>02</i>Next at the counter{nb && <span className="r">{countdown(next!.at, now)}</span>}</h2>
          {nb ? (
            <>
              <div className="who">
                <span className="av" aria-hidden="true">{initials(nb.customer_name)}</span>
                <div><b><Link href={`/staff/b/${nb.code}`}>{nb.customer_name}</Link></b><span>{nb.code}{nb.phone && <> · <a href={`tel:${nb.phone}`}>{nb.phone}</a></>}</span></div>
              </div>
              <div className="facts">
                <div><span>Bags</span><b>{bagsText(nb, bagSizes)}</b></div>
                <div><span>{nextOwes ? "Still to pay" : "Paid"}</span><b className={nextOwes ? "warn" : ""}>{ksh(nextOwes || paid(nb))}</b></div>
                <div><span>Drop-off</span><b>{time(nb.drop_at)}</b></div>
                <div><span>Pick-up</span><b>{time(nb.pick_at)} · {hoursOf(nb)} h</b></div>
              </div>
              <Link className="btn main wide" href={`/staff/b/${nb.code}`}>{nextOwes ? "Take payment" : nb.status === "stored" ? "Hand over bags" : `Check in & print ${nb.booking_bags.length} ${nb.booking_bags.length === 1 ? "tag" : "tags"}`}</Link>
              <p className="faint">{nb.message_consent ? "WhatsApp updates on" : "No messages: call if needed"}</p>
            </>
          ) : <p className="muted">Nobody else is due today.</p>}
        </section>

        <section className="panel feedpanel" aria-label="Live activity">
          <h2><i>03</i>Live activity <Link href="/staff/activity">See all</Link></h2>
          <Feed events={events} now={now} />
        </section>

        <section className="panel" aria-label="Shelves by bag size">
          <h2><i>04</i>Shelves by bag size <Link href="/staff/shop">Shelf map</Link></h2>
          <ul className="meters">
            {shelves.map((s) => (
              <li key={s.id} className={tight(s)}>
                <span>{s.name}</span><span className="mono">{s.used} of {s.shelves} used{s.bags.some((b) => b.moved) ? ` · ${s.bags.filter((b) => b.moved).length} moved up` : ""}</span>
                <i style={{ "--w": `${Math.min(100, (s.used / s.shelves) * 100)}%` } as React.CSSProperties} />
              </li>
            ))}
          </ul>
        </section>
      </aside>
      {late.some((b) => !b.late_read_at) && <i className="lateflag" hidden />}
    </div>
  );
}
