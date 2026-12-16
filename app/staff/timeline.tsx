import Link from "next/link";
import { dayKey, hourOf, time, type Booking } from "@/lib/stats";

const hours = Array.from({ length: 16 }, (_, i) => i + 7);

/** Today from 07:00 to 22:00: arrivals above, pick-ups below. */
export default function Timeline({ rows, now }: { rows: Booking[]; now: number }) {
  const today = dayKey(now);
  const lanes = [
    { name: "Arrivals", view: "arriving", at: "drop_at", rows: rows.filter((b) => ["confirmed", "stored", "collected"].includes(b.status)) },
    { name: "Pick-ups", view: "pickups", at: "pick_at", rows: rows.filter((b) => ["confirmed", "stored", "collected"].includes(b.status)) },
  ] as const;
  const minutes = (now + 3 * 36e5) % 864e5 / 6e4 - 7 * 60;
  return (
    <div className="timeline">
      {lanes.map((lane) => (
        <div key={lane.name} className="lane" role="group" aria-label={lane.name}>
          <span className="muted">{lane.name}</span>
          {hours.map((h) => {
            const here = lane.rows.filter((b) => dayKey(b[lane.at]) === today && hourOf(b[lane.at]) === h);
            if (here.length === 0) return <i key={h} />;
            if (here.length > 1) {
              const names = here.map((b) => b.customer_name).join(", ");
              return <Link key={h} href={`/staff/bookings?view=${lane.view}`} title={names} aria-label={`${h}:00, ${here.length} bookings: ${names}`}>{here.length}</Link>;
            }
            const [b] = here;
            const done = lane.at === "drop_at" ? b.status !== "confirmed" : b.status === "collected";
            const label = `${time(b[lane.at])} ${b.customer_name}${done ? ", done" : ""}`;
            return <Link key={h} href={`/staff/b/${b.code}`} className={done ? "done" : ""} title={label} aria-label={label}>{b.customer_name.slice(0, 2)}</Link>;
          })}
        </div>
      ))}
      <div className="lane hours" aria-hidden="true"><span />{hours.map((h) => <small key={h}>{String(h).padStart(2, "0")}</small>)}</div>
      {minutes >= 0 && minutes <= 16 * 60 && (
        <div className="nowline"><b style={{ left: `${(minutes / (16 * 60)) * 100}%` }}><span>Now</span></b></div>
      )}
    </div>
  );
}
