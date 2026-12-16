import { requireStaff } from "@/lib/staff";
import { live, overdue, unpaid } from "@/lib/stats";
import { load } from "../data";
import List from "../list";
import Shell from "../shell";

export const metadata = { title: "Alerts: Wekabag", robots: { index: false } };

export default async function Alerts() {
  const staff = await requireStaff();
  const { now, rows, open } = await load();
  const soon = open.filter((b) => b.status === "confirmed" && Date.parse(b.drop_at) > now && Date.parse(b.drop_at) < now + 36e5);
  const refunds = rows.filter((b) => b.payments.some((p) => p.status === "refund_due"));
  return (
    <Shell staff={staff}>
      <div className="page">
        <h1>Alerts</h1>
        <h2>Overdue pick-ups</h2>
        <List rows={open.filter((b) => overdue(b, now))} when="pick_at" empty="No bags are overdue." />
        <h2>Arriving within the hour</h2>
        <List rows={soon} empty="Nobody is due in the next hour." />
        <h2>Bags stored but not fully paid</h2>
        <List rows={open.filter((b) => b.status === "stored" && live(b, now) && unpaid(b))} empty="Every stored bag is paid for." />
        <h2>Refunds to make</h2>
        <List rows={refunds} empty="No refunds waiting." />
      </div>
    </Shell>
  );
}
