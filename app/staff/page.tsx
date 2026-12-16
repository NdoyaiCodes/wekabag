import Link from "next/link";
import { redirect } from "next/navigation";
import { normalisePhone } from "@/lib/booking";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { logout } from "./actions";

export const metadata = { title: "Today: Wekabag", robots: { index: false } };

type Row = {
  code: string; customer_name: string; drop_at: string; pick_at: string;
  booking_bags: { id: number }[]; payments: { status: string }[];
};

const zone = "Africa/Nairobi";
const time = (iso: string) => new Intl.DateTimeFormat("en-GB", { timeStyle: "short", timeZone: zone }).format(new Date(iso));
const dayAndTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: zone }).format(new Date(iso));

function List({ title, rows, when }: { title: string; rows: Row[]; when: (row: Row) => string }) {
  return (
    <section>
      <h2>{title} ({rows.length})</h2>
      {rows.length === 0 && <p className="muted">Nothing here.</p>}
      <ul>
        {rows.map((row) => (
          <li key={row.code}>
            <span>
              <strong><Link href={`/staff/b/${row.code}`}>{row.customer_name}</Link></strong>
              <span className="muted">
                {row.code} · {row.booking_bags.length} {row.booking_bags.length === 1 ? "bag" : "bags"} ·{" "}
                {row.payments.some((p) => p.status === "paid") ? "Paid" : "Not paid"}
              </span>
            </span>
            <span className="price">{when(row)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Found = { code: string; customer_name: string; status: string; drop_at: string };

async function search(query: string): Promise<Found[]> {
  // only letters, numbers, spaces and + reach the database filter
  const q = query.replace(/[^\p{L}\p{N} +]/gu, "").trim().slice(0, 50);
  if (q.length < 3) return [];
  const phone = normalisePhone(q);
  const filter = phone ? `phone=eq.${encodeURIComponent(phone)}` : `customer_name=ilike.${encodeURIComponent(`*${q}*`)}`;
  return db<Found[]>(`bookings?${filter}&select=code,customer_name,status,drop_at&order=drop_at.desc&limit=20`);
}

export default async function Today({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const staff = await requireStaff();
  const q = String((await searchParams).q ?? "").trim();
  if (/^[0-9a-f]{8}$/i.test(q)) redirect(`/staff/b/${q.toUpperCase()}`);
  const found = q ? await search(q) : null;
  const now = new Date();
  // Nairobi is always UTC+3
  const start = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(now)}T00:00+03:00`);
  const end = new Date(start.getTime() + 864e5);
  const list = (filter: string, order: string) =>
    db<Row[]>(`bookings?location_id=eq.1&${filter}&order=${order}&select=code,customer_name,drop_at,pick_at,booking_bags(id),payments(status)`);

  const [arrivals, pickups, overdue, [shop], used] = await Promise.all([
    list(`status=eq.confirmed&drop_at=gte.${start.toISOString()}&drop_at=lt.${end.toISOString()}`, "drop_at"),
    list(`status=eq.stored&pick_at=gte.${now.toISOString()}&pick_at=lt.${end.toISOString()}`, "pick_at"),
    list(`status=eq.stored&pick_at=lt.${now.toISOString()}`, "pick_at"),
    db<{ total_space: number }[]>("locations?id=eq.1&select=total_space"),
    db<number>("rpc/space_peak", { p_location: 1, p_from: now, p_to: new Date(now.getTime() + 60_000) }),
  ]);

  return (
    <main>
      <p className="logo">wekabag</p>
      <h1>Today</h1>
      <p className="notice">
        <strong>{Math.max(shop.total_space - used, 0)}</strong> of {shop.total_space} spaces free right now
      </p>
      <form className="search">
        <label>
          Booking code, phone or name
          <input name="q" defaultValue={q} autoComplete="off" />
        </label>
        <button className="secondary">Find booking</button>
      </form>
      {found && (
        <section>
          <h2>Found ({found.length})</h2>
          {found.length === 0 && <p className="muted">No booking matches. Type at least 3 characters.</p>}
          <ul>
            {found.map((row) => (
              <li key={row.code}>
                <span>
                  <strong><Link href={`/staff/b/${row.code}`}>{row.customer_name}</Link></strong>
                  <span className="muted">{row.code} · {row.status.replace("_", " ")}</span>
                </span>
                <span>{dayAndTime(row.drop_at)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <Link className="primary" href="/staff/walk-in">New walk-in</Link>
      {overdue.length > 0 && <div className="overdue"><List title="Overdue" rows={overdue} when={(r) => dayAndTime(r.pick_at)} /></div>}
      <List title="Arriving" rows={arrivals} when={(r) => time(r.drop_at)} />
      <List title="Picking up" rows={pickups} when={(r) => time(r.pick_at)} />
      <form action={logout}>
        <p className="muted">Signed in as {staff.name}</p>
        <button className="secondary">Sign out</button>
      </form>
    </main>
  );
}
