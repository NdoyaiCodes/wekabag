import { requireStaff } from "@/lib/staff";
import { dayKey, pickingUp } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load } from "../data";
import List from "../list";
import Tiles from "../tiles";
import Timeline from "../timeline";

/** The whole day: the numbers, how busy each hour is, then everyone still to come by name. */
export default async function PlanView() {
  await requireStaff();
  const { now, rows, open, stored, shop } = await load();
  const arrivals = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === dayKey(now));
  const leaving = open.filter((b) => pickingUp(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at));
  return (
    <div className="page wide">
      <h1><Decode>{`Day plan, ${shop.name}`}</Decode></h1>
      <Tiles open={open} stored={stored} now={now} />
      <div className="card hourly">
        <div className="head"><h2>Bookings each hour</h2><span className="muted">Faded means done</span></div>
        <Timeline rows={rows} now={now} shop={shop} />
      </div>
      <div className="pair">
        <div className="card"><h2>Still to arrive: <CountUp value={arrivals.length} /></h2><List rows={arrivals} perPage={3} empty="Nobody else is due to drop off." /></div>
        <div className="card"><h2>Still to pick up: <CountUp value={leaving.length} /></h2><List rows={leaving} perPage={3} when="pick_at" empty="Nobody else is due to pick up." /></div>
      </div>
    </div>
  );
}
