import { requireStaff } from "@/lib/staff";
import { dayKey, hourOf, openHours, pickingUp } from "@/lib/stats";
import { Bars } from "../charts";
import CountUp from "../count-up";
import { load } from "../data";
import List from "../list";
import Tiles from "../tiles";

/** The whole day: the numbers, how busy each hour is, then everyone still to come by name. */
export default async function PlanView() {
  await requireStaff();
  const { now, rows, open, stored, shop } = await load();
  const arrivals = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === dayKey(now));
  const hours = openHours(shop);
  const busy = rows.filter((b) => ["confirmed", "stored", "collected"].includes(b.status));
  const at = (iso: string, h: number) => (dayKey(iso) === dayKey(now) && hourOf(iso) === h ? 1 : 0);
  const perHour = hours.map((h) => busy.reduce((n, b) => n + at(b.drop_at, h) + at(b.pick_at, h), 0));
  const leaving = open.filter((b) => pickingUp(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at));
  return (
    <div className="page wide">
      <h1>{`Day plan, ${shop.name}`}</h1>
      <Tiles open={open} stored={stored} now={now} />
      <div className="card hourly">
        <h2>Drop-offs and pick-ups each hour <span className="r">The lit bar is now</span></h2>
        <Bars values={perHour} labels={hours.map((h) => String(h).padStart(2, "0"))} mark={(i) => hours[i] === hourOf(now)} label="Drop-offs and pick-ups each hour today" />
      </div>
      <div className="pair">
        <div className="card"><h2>Still to arrive: <CountUp value={arrivals.length} /></h2><List rows={arrivals} perPage={3} empty="Nobody else is due to drop off." /></div>
        <div className="card"><h2>Still to pick up: <CountUp value={leaving.length} /></h2><List rows={leaving} perPage={3} when="pick_at" empty="Nobody else is due to pick up." /></div>
      </div>
    </div>
  );
}
