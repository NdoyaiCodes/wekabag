import { requireStaff } from "@/lib/staff";
import { overdue, unpaid } from "@/lib/stats";
import { load } from "../data";
import List from "../list";
import { severe } from "../warning";

export default async function AlertsView() {
  await requireStaff();
  const { now, rows, open } = await load();
  const weather = await severe();
  const soon = open.filter((b) => b.status === "confirmed" && Date.parse(b.drop_at) > now && Date.parse(b.drop_at) < now + 36e5);
  const refunds = rows.filter((b) => b.payments.some((p) => p.status === "refund_due"));
  return (
      <div className="page wide">
        <h1>Alerts</h1>
        {weather && <p className="notice"><strong>{weather.text}</strong> From the forecast, not an official warning.</p>}
        <div className="pair">
          <section className="card"><h2>Overdue pick-ups</h2><List rows={open.filter((b) => overdue(b, now))} perPage={3} when="pick_at" empty="No bags are overdue." /></section>
          <section className="card"><h2>Arriving within the hour</h2><List rows={soon} perPage={3} empty="Nobody is due in the next hour." /></section>
          <section className="card">
            <h2>Bags stored but not fully paid</h2>
            <List rows={open.filter((b) => b.status === "stored" && unpaid(b, now))} perPage={3} empty="Every stored bag is paid for." />
          </section>
          <section className="card"><h2>Refunds to make</h2><List rows={refunds} perPage={3} empty="No refunds waiting." /></section>
        </div>
      </div>
  );
}
