import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/server";
import { publicDemoAccess, requireStaff } from "@/lib/staff";
import { dayAndTime, ksh } from "@/lib/stats";
import Shell from "../shell";
import { CustomerTool, RetryButton } from "./forms";
import { ShiftRoster } from "../shifts/roster";

export const metadata = { title: "Admin: Wekabag", robots: { index: false } };

type Sent = { id: number; kind: string; status: string; attempts: number; created_at: string; phone: string | null; bookings: { code: string } | null };
const said: Record<string, string> = { queued: "Waiting", sent: "Sent", delivered: "Delivered", read: "Read", failed: "Failed", preview: "Not sent (demo)" };

export default async function Admin() {
  const staff = await requireStaff();
  if (staff.role !== "owner") notFound();
  // every shop: this is the owner's queue of things that need a person
  const [refunds, failed, missing, critical, log] = await Promise.all([
    db<{ code: string; customer_name: string; payments: { amount: number }[] }[]>("bookings?select=code,customer_name,payments!inner(amount)&payments.status=eq.refund_due&limit=50"),
    db<{ id: number }[]>("messages?incoming=is.false&status=eq.failed&select=id&limit=99"),
    db<{ tag: string; bookings: { code: string; customer_name: string } }[]>("booking_bags?status=eq.missing&select=tag,bookings(code,customer_name)&limit=50"),
    db<{ id: number }[]>("incidents?severity=eq.critical&status=in.(open,under_review,awaiting_customer)&select=id&limit=99"),
    // shortcut: the newest 50 sent messages, add paging when the log is used daily
    db<Sent[]>("messages?incoming=is.false&select=id,kind,status,attempts,created_at,phone,bookings(code)&order=id.desc&limit=50"),
  ]);
  const count = refunds.length + failed.length + missing.length + critical.length;
  return (
    <Shell staff={staff} active="admin">
      <div className="page wide">
        <div className="head"><h1>Admin</h1><Link href="/staff/admin/metrics">How each number is worked out</Link></div>
        <div className="cols">
          <section className="card">
            <h2>Needs checking <span className="muted">{count}</span></h2>
            {count === 0 && <p className="muted">Nothing waiting. Refunds, failed messages, missing bags and critical incidents show here.</p>}
            <ul className="admin-list">
              {refunds.map((r) => <li key={r.code}><Link href={`/staff/b/${r.code}`}>Refund {ksh(r.payments.reduce((n, p) => n + p.amount, 0))} to {r.customer_name} · {r.code}</Link></li>)}
              {missing.map((m) => <li key={m.tag} className="bad"><Link href={`/staff/b/${m.bookings.code}`}>Bag {m.tag} missing · {m.bookings.customer_name}</Link></li>)}
              {critical.length > 0 && <li className="bad"><Link href="/staff/incidents">{critical.length} critical incident{critical.length === 1 ? "" : "s"} open</Link></li>}
              {failed.length > 0 && <li><a href="#log">{failed.length} message{failed.length === 1 ? "" : "s"} not delivered</a></li>}
            </ul>
          </section>
          <section className="card">
            <h2>Customer records</h2>
            <p className="muted">Look up a customer by phone. If they ask, delete their personal details.</p>
            <CustomerTool />
          </section>
        </div>
        {publicDemoAccess && <ShiftRoster compact />}
        <section className="card" id="log">
          <h2>Messages sent</h2>
          <p className="muted">Newest 50. A failed message can be tried up to 5 times.</p>
          <div className="scroll"><table>
            <thead><tr><th>When</th><th>To</th><th>Booking</th><th>Status</th><th>Tries</th><th /></tr></thead>
            <tbody>
              {log.map((m) => (
                <tr key={m.id}>
                  <td>{dayAndTime(m.created_at)}</td>
                  <td>{m.phone ? `•••${m.phone.slice(-3)}` : "Deleted"}</td>
                  <td>{m.bookings ? <Link href={`/staff/b/${m.bookings.code}`}>{m.bookings.code}</Link> : "—"}</td>
                  <td className={m.status === "failed" ? "bad" : ""}>{said[m.status] ?? m.status}</td>
                  <td>{m.attempts}</td>
                  <td>{m.status === "failed" && m.attempts < 5 && <RetryButton id={m.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {log.length === 0 && <p className="muted">No messages sent yet.</p>}
        </section>
      </div>
    </Shell>
  );
}
