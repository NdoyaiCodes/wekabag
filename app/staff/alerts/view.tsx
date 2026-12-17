import { requireStaff } from "@/lib/staff";
import { overdue, unpaid } from "@/lib/stats";
import Decode from "../decode";
import { load, marked } from "../data";
import List from "../list";
import { ReadTabs } from "../marks";
import Sort from "../sort";
import { severe } from "../warning";

export default async function AlertsView() {
  await requireStaff();
  const { now, rows, open } = await load();
  const weather = await severe();
  const read = await marked("read");
  const late = open.filter((b) => overdue(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at));
  const [todo, done] = [late.filter((b) => !read.includes(b.code)), late.filter((b) => read.includes(b.code))];
  const soon = open.filter((b) => b.status === "confirmed" && Date.parse(b.drop_at) > now && Date.parse(b.drop_at) < now + 36e5);
  const refunds = rows.filter((b) => b.payments.some((p) => p.status === "refund_due"));
  return (
      <div className="page wide">
        <h1><Decode>Alerts</Decode></h1>
        {weather && <p className="notice"><strong>{weather.text}</strong> From the forecast, not an official warning.</p>}
        <Sort name="alerts" className="pair" items={[
          { id: "overdue", label: "overdue pick-ups", node: <section className="card overdue"><h2>Overdue pick-ups</h2>
            <ReadTabs unread={todo.length} read={done.length}>
              <List key="todo" rows={todo} perPage={2} when="pick_at" read={false} empty={late.length ? "You have read them all." : "No bags are overdue."} />
              <List key="done" rows={done} perPage={2} when="pick_at" read empty="Nothing marked as read yet." />
            </ReadTabs>
          </section> },
          { id: "soon", label: "arriving within the hour", node: <section className="card"><h2>Arriving within the hour</h2><List rows={soon} perPage={2} empty="Nobody is due in the next hour." /></section> },
          { id: "unpaid", label: "bags not fully paid", node: (
          <section className="card">
            <h2>Bags stored but not fully paid</h2>
            <List rows={open.filter((b) => b.status === "stored" && unpaid(b, now))} perPage={2} empty="Every stored bag is paid for." />
          </section>
          ) },
          { id: "refunds", label: "refunds to make", node: <section className="card"><h2>Refunds to make</h2><List rows={refunds} perPage={2} empty="No refunds waiting." /></section> },
        ]} />
      </div>
  );
}
