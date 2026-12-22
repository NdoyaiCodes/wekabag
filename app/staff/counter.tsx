// The staff desk: what is happening at this counter today, and the next thing to do.
import Link from "next/link";
import { db } from "@/lib/server";
import { countdown, dayKey, ksh, missed, nextUp, overdue, owes, paid, roomFor, time, type Booking } from "@/lib/stats";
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
    if (group === "arriving") return { ...base, chip: owed ? `Booked · owes ${ksh(owed)}` : `Booked · paid ${ksh(paid(b))}`, tone: owed ? "warn" : "ok", action: owed ? "Take payment" : "Check in & tag" };
    if (group === "overdue") return { ...base, chip: `Overdue (${countdown(b.pick_at, now).replace(" late", "")})`, tone: "bad", action: "Hand over" };
    if (group === "storage") return { ...base, chip: owed ? `In storage · owes ${ksh(owed)}` : "In storage", tone: owed ? "warn" : "plain", action: "Manage" };
    if (group === "missed") return { ...base, chip: "Did not arrive", tone: "plain", action: "Open" };
    return { ...base, chip: "Collected ✓", tone: "done", action: null, note: `Paid ${ksh(paid(b))}` };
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
  const sizeUse = bagSizes.map((s) => {
    const count = stored.reduce((n, b) => n + b.booking_bags.filter((bag) => bag.bag_size_id === s.id).length, 0);
    return { name: s.name, count, spaces: count * s.space };
  });

  return (
    <div className="counter">
      <section className="strip" aria-label="Right now">
        <div><p className="big"><CountUp value={free} /> free</p><p>Capacity: {used} / {shop.total_space} spaces used</p><p className="mono">{roomFor(free, bagSizes)}</p></div>
        <div><p className="big"><CountUp value={bags} /> stored</p><p>Bags in storage · {stored.length} {stored.length === 1 ? "booking" : "bookings"}</p></div>
        <div>
          <p className="big">Next {nb ? <CountUp value={time(next!.at)} /> : "—"}</p>
          <p>{nb ? `${nb.status === "stored" ? "Pick-up" : "Arrival"} ${countdown(next!.at, now)} · ${nb.customer_name} · ${nb.booking_bags.length} ${nb.booking_bags.length === 1 ? "bag" : "bags"}` : "Nobody else is due today"}</p>
        </div>
        <div>
          <p className="big"><CountUp value={late.length} /> overdue</p>
          {late.length > 0 ? <Link className="chip bad" href="/staff/alerts">Late pick-ups · call customer</Link> : <p>No late pick-ups</p>}
        </div>
        <div className="deskacts">
          <Link className="btn" href="/staff/walk-in">+ New walk-in</Link>
          <Link className="btn gold" href="/staff/ticket">Scan ticket</Link>
          <Link className="btn ghost" href="/staff/day">End of day</Link>
        </div>
      </section>

      <section className="panel queue" aria-label="Today's desk queue">
        <h2>Today&apos;s desk queue</h2>
        <Queue rows={queue} />
      </section>

      <aside className="side">
        <section className={nb ? "panel next on" : "panel next"} aria-label="Next customer at the counter">
          <h2>Next customer at counter</h2>
          {nb ? (
            <>
              <p className="who"><b>{nb.customer_name}</b> · <span className="mono">{nb.code}</span>{nb.phone && <> · <a href={`tel:${nb.phone}`}>{nb.phone}</a></>}</p>
              <p className="mono">{bagsText(nb, bagSizes)}</p>
              <p className="mono">Drop-off {time(nb.drop_at)} | Pick-up {time(nb.pick_at)} ({Math.max(1, Math.ceil((Date.parse(nb.pick_at) - Date.parse(nb.drop_at)) / 36e5))} h)</p>
              <p className="mono">{nextOwes ? <span className="warn">Still to pay: {ksh(nextOwes)}</span> : `Paid: ${ksh(paid(nb))}`}</p>
              <Link className="btn gold wide" href={`/staff/b/${nb.code}`}>{nextOwes ? "Take payment" : nb.status === "stored" ? "Hand over bags" : `Check in & tag (${nb.booking_bags.length})`}</Link>
              <p className="mono faint">{nb.message_consent ? "WhatsApp updates on" : "No messages: call if needed"}</p>
            </>
          ) : <p className="muted">Nobody else is due today.</p>}
        </section>

        <section className="panel feedpanel" aria-label="Live activity">
          <h2>Live activity feed <Link href="/staff/activity">See all ›</Link></h2>
          <Feed events={events} now={now} />
        </section>

        <section className="panel" aria-label="Shop capacity by bag size">
          <h2>Shop capacity by bag size <Link href="/staff/shop">Shelf map ›</Link></h2>
          <ul className="meters">
            {sizeUse.map((s) => (
              <li key={s.name}>
                <span>{s.name}</span><span className="mono">{s.count} {s.count === 1 ? "bag" : "bags"} · {s.spaces} spaces</span>
                <i style={{ "--w": `${Math.min(100, (s.spaces / shop.total_space) * 100)}%` } as React.CSSProperties} />
              </li>
            ))}
            <li className="total"><span>All spaces</span><span className="mono">{used} / {shop.total_space} used ({Math.round((used / shop.total_space) * 100)}%)</span>
              <i style={{ "--w": `${Math.min(100, (used / shop.total_space) * 100)}%` } as React.CSSProperties} /></li>
          </ul>
        </section>
      </aside>
      {late.some((b) => !b.late_read_at) && <i className="lateflag" hidden />}
    </div>
  );
}
