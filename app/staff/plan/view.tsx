import { requireStaff } from "@/lib/staff";
import { load } from "../data";
import Tiles from "../tiles";
import Timeline from "../timeline";

/** The whole day: the numbers, then who comes and goes each hour. */
export default async function PlanView() {
  await requireStaff();
  const { now, rows, open, stored, shop } = await load();
  return (
    <div className="page wide">
      <h1>Day plan, {shop.name}</h1>
      <Tiles open={open} stored={stored} now={now} />
      <div className="card">
        <div className="head"><h2>Today, hour by hour</h2><span className="muted">Faded means done</span></div>
        <Timeline rows={rows} now={now} />
      </div>
    </div>
  );
}
