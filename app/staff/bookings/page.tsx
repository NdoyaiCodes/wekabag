import Link from "next/link";
import { redirect } from "next/navigation";
import { normalisePhone } from "@/lib/booking";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { dayKey, overdue, unpaid, type Booking } from "@/lib/stats";
import { load, SELECT } from "../data";
import List from "../list";
import Shell from "../shell";

export const metadata = { title: "Bookings: Wekabag", robots: { index: false } };

async function search(query: string): Promise<Booking[]> {
  // only letters, numbers, spaces and + reach the database filter
  const q = query.replace(/[^\p{L}\p{N} +]/gu, "").trim().slice(0, 50);
  if (q.length < 3) return [];
  const phone = normalisePhone(q);
  const filter = phone ? `phone=eq.${encodeURIComponent(phone)}` : `customer_name=ilike.${encodeURIComponent(`*${q}*`)}`;
  return db<Booking[]>(`bookings?${filter}&${SELECT}&order=drop_at.desc&limit=30`);
}

const views = { all: "All", arriving: "Arriving", stored: "Stored", pickups: "Picking up", overdue: "Overdue", unpaid: "Unpaid", collected: "Collected" };

export default async function Bookings({ searchParams }: { searchParams: Promise<{ q?: string; view?: string }> }) {
  const staff = await requireStaff();
  const params = await searchParams;
  const q = String(params.q ?? "").trim();
  if (/^[0-9a-f]{8}$/i.test(q)) redirect(`/staff/b/${q.toUpperCase()}`);
  const view = (params.view && Object.hasOwn(views, params.view) ? params.view : "all") as keyof typeof views;

  let found: Booking[];
  if (q) found = await search(q);
  else {
    const { now, rows, open } = await load();
    const today = dayKey(now);
    found = {
      all: () => [...rows].reverse(),
      arriving: () => open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today),
      stored: () => open.filter((b) => b.status === "stored"),
      pickups: () => open.filter((b) => b.status === "stored" && dayKey(b.pick_at) === today),
      overdue: () => open.filter((b) => overdue(b, now)),
      unpaid: () => open.filter(unpaid),
      collected: () => rows.filter((b) => b.status === "collected"),
    }[view]();
  }

  return (
    <Shell staff={staff} active="bookings">
      <div className="page">
        <h1>Bookings</h1>
        <form className="card search" action="/staff/bookings">
          <label>Booking code, phone or name<input name="q" defaultValue={q} autoComplete="off" /></label>
          <button className="primary">Find booking</button>
        </form>
        <nav className="filters" aria-label="Filter bookings">
          {Object.entries(views).map(([key, label]) => (
            <Link key={key} href={`/staff/bookings?view=${key}`} aria-current={!q && view === key ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <p className="muted">{found.length} {q ? "matching your search" : "shown"}</p>
        <List rows={found} when={view === "pickups" || view === "overdue" ? "pick_at" : "drop_at"}
          empty={q ? "No booking matches. Type at least 3 characters." : "Nothing here."} />
      </div>
    </Shell>
  );
}
