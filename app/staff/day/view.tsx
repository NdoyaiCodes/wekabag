import { requireStaff } from "@/lib/staff";
import { dayKey, unpaid } from "@/lib/stats";
import { load, moneySince } from "../data";
import List from "../list";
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
        <h1>End of day, {shop.name}</h1>
        <div className="pair">
          {owner && (
            <div className="card">
              <h2>Money received today</h2>
              <ul>
                <li><span>Cash</span><strong className="price">KSh {sum(true).toLocaleString("en-GB")}</strong></li>
                <li><span>M-Pesa, Airtel and card (test)</span><strong className="price">KSh {sum(false).toLocaleString("en-GB")}</strong></li>
              </ul>
              <Goal goal={shop.daily_goal} />
            </div>
          )}
          <div className="card"><h2>Still here: {bags} {bags === 1 ? "bag" : "bags"}</h2><List rows={stored} when="pick_at" empty="The shelves are empty." /></div>
          <div className="card"><h2>Not fully paid</h2><List rows={open.filter((b) => unpaid(b, now))} perPage={2} empty="Everything is paid." /></div>
          <div className="card"><h2>Due today, not arrived</h2><List rows={missed} perPage={2} empty="Everyone arrived." /></div>
        </div>
      </div>
  );
}
