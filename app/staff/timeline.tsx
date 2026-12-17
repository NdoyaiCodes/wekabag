import Link from "next/link";
import CountUp from "./count-up";
import { dayKey, hourOf, openHours, time, type Booking, type Opening } from "@/lib/stats";

/** Today while the shop is open: arrivals above, pick-ups below, with how many there are each hour. */
export default function Timeline({ rows, now, shop }: { rows: Booking[]; now: number; shop: Opening }) {
  const hours = openHours(shop);
  const today = dayKey(now);
  const lanes = [
    { name: "Arrivals", view: "arriving", at: "drop_at", rows: rows.filter((b) => ["confirmed", "stored", "collected"].includes(b.status)) },
    { name: "Pick-ups", view: "pickups", at: "pick_at", rows: rows.filter((b) => ["confirmed", "stored", "collected"].includes(b.status)) },
  ] as const;
  const minutes = (now + 3 * 36e5) % 864e5 / 6e4 - hours[0] * 60;
  return (
    <div className="timeline" style={{ "--hours": hours.length } as React.CSSProperties}>
      {lanes.map((lane) => (
        <div key={lane.name} className="lane" role="group" aria-label={lane.name}>
          <span className="muted">{lane.name}</span>
          {hours.map((h) => {
            const here = lane.rows.filter((b) => dayKey(b[lane.at]) === today && hourOf(b[lane.at]) === h);
            if (here.length === 0) return <i key={h} />;
            if (here.length > 1) {
              const names = here.map((b) => b.customer_name).join(", ");
              return <Link key={h} href={`/staff/bookings?view=${lane.view}`} title={names} aria-label={`${h}:00, ${here.length} bookings: ${names}`}><CountUp value={here.length} /></Link>;
            }
            const [b] = here;
            const done = lane.at === "drop_at" ? b.status !== "confirmed" : b.status === "collected";
            const label = `${time(b[lane.at])} ${b.customer_name}${done ? ", done" : ""}`;
            return <Link key={h} href={`/staff/b/${b.code}`} className={done ? "done" : ""} title={label} aria-label={label}><CountUp value={1} /></Link>;
          })}
        </div>
      ))}
      <div className="lane hours" aria-hidden="true"><span />{hours.map((h) => <small key={h}><CountUp value={String(h).padStart(2, "0")} /></small>)}</div>
      {minutes >= 0 && minutes <= hours.length * 60 && (
        <div className="nowline"><b style={{ left: `${(minutes / (hours.length * 60)) * 100}%` }}><span>Now</span></b></div>
      )}
    </div>
  );
}
