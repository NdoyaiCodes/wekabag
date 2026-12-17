import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { dayKey, ksh, time, unpaid } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load, moneySince } from "../data";
import List from "../list";
import Sort from "../sort";
import Save from "../account/save";
import { countCash } from "./actions";

type Count = { counted: number; expected?: number; created_at: string; staff: { name: string } | null };
const verdict = (over: number) => (over === 0 ? "it matches" : `${ksh(Math.abs(over))} ${over > 0 ? "too much" : "short"}`);

export default async function DayView() {
  const staff = await requireStaff();
  const owner = staff.role === "owner";
  const { now, open, stored, shop } = await load();
  const money = owner ? await moneySince(dayKey(now)) : [];
  // only the owner's page ever receives the expected figure
  const [count] = await db<Count[]>(`cash_counts?location_id=eq.${shop.id}&day=eq.${dayKey(now)}&select=counted,${owner ? "expected," : ""}created_at,staff(name)&order=id.desc&limit=1`);
  const sum = (counter: boolean) => money.filter((p) => (p.method === "location") === counter).reduce((n, p) => n + p.amount, 0);
  const missed = open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === dayKey(now) && Date.parse(b.drop_at) < now);
  const bags = stored.reduce((n, b) => n + b.booking_bags.length, 0);
  return (
      <div className="page wide">
        <h1><Decode>{`End of day, ${shop.name}`}</Decode></h1>
        <Sort name="day" className="pair" items={[
          { id: "money", label: "money today", node: (
            <div className="card">
              <h2>{owner ? "Money received today" : "Count the cash"}</h2>
              {owner && <ul>
                <li><span>Cash</span><strong className="price">KSh <CountUp value={sum(true)} /></strong></li>
                <li><span>M-Pesa, Airtel and card (test)</span><strong className="price">KSh <CountUp value={sum(false)} /></strong></li>
              </ul>}
              <Save action={countCash} label="Save count" className="inline" clear>
                <input type="hidden" name="shop" value={shop.id} />
                <label>Today&apos;s cash in the till, KSh<input name="counted" inputMode="numeric" pattern="[0-9]{1,8}" required autoComplete="off" /></label>
              </Save>
              {count && <p className={count.expected !== undefined && count.expected !== count.counted ? "error" : "muted"}>
                Counted {ksh(count.counted)} at {time(count.created_at)}{count.staff && ` by ${count.staff.name}`}{count.expected !== undefined && `: ${verdict(count.counted - count.expected)}`}
              </p>}
            </div>
          ) },
          { id: "here", label: "still here", node: <div className="card"><h2>Still here: <CountUp value={bags} /> {bags === 1 ? "bag" : "bags"}</h2><List rows={stored} perPage={2} when="pick_at" empty="The shelves are empty." /></div> },
          { id: "unpaid", label: "not fully paid", node: <div className="card"><h2>Not fully paid</h2><List rows={open.filter((b) => unpaid(b, now))} perPage={2} empty="Everything is paid." /></div> },
          { id: "missed", label: "not arrived", node: <div className="card"><h2>Due today, not arrived</h2><List rows={missed} perPage={2} empty="Everyone arrived." /></div> },
        ]} />
      </div>
  );
}
