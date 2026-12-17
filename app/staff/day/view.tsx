import { requireStaff } from "@/lib/staff";
import { dayKey, unpaid } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load, moneySince } from "../data";
import List from "../list";
import Sort from "../sort";
import Goal from "./goal";

export default async function DayView() {
  const staff = await requireStaff();
  const owner = staff.role === "owner";
  const { now, open, stored, shop } = await load();
  const money = owner ? await moneySince(dayKey(now)) : [];
  const sum = (counter: boolean) => money.filter((p) => (p.method === "location") === counter).reduce((n, p) => n + p.amount, 0);
  const missed = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === dayKey(now) && Date.parse(b.drop_at) < now);
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  return (
      <div className="page wide">
        <h1><Decode>{`End of day, ${shop.name}`}</Decode></h1>
        <Sort name="day" className="pair" items={[
          owner && { id: "money", label: "money received", node: (
            <div className="card">
              <h2>Money received today</h2>
              <ul>
                <li><span>Cash</span><strong className="price">KSh <CountUp value={sum(true)} /></strong></li>
                <li><span>M-Pesa, Airtel and card (test)</span><strong className="price">KSh <CountUp value={sum(false)} /></strong></li>
              </ul>
              <Goal goal={shop.daily_goal} />
            </div>
          ) },
          { id: "here", label: "still here", node: <div className="card"><h2>Still here: <CountUp value={bags} /> {bags === 1 ? "bag" : "bags"}</h2><List rows={stored} perPage={2} when="pick_at" empty="The shelves are empty." /></div> },
          { id: "unpaid", label: "not fully paid", node: <div className="card"><h2>Not fully paid</h2><List rows={open.filter((b) => unpaid(b, now))} perPage={2} empty="Everything is paid." /></div> },
          { id: "missed", label: "not arrived", node: <div className="card"><h2>Due today, not arrived</h2><List rows={missed} perPage={2} empty="Everyone arrived." /></div> },
        ]} />
      </div>
  );
}
