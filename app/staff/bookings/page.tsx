import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import { dayKey, inOrder, overdue, pickingUp, unpaid, type Booking } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load, search } from "../data";
import Filters from "../filters";
import List from "../list";
import Shell from "../shell";

export const metadata = { title: "Bookings: Wekabag", robots: { index: false } };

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
      all: () => inOrder(rows, now),
      arriving: () => open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today),
      stored: () => open.filter((b) => b.status === "stored"),
      pickups: () => open.filter((b) => pickingUp(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at)),
      overdue: () => open.filter((b) => overdue(b, now)),
      unpaid: () => inOrder(open.filter((b) => unpaid(b, now)), now),
      collected: () => rows.filter((b) => b.status === "collected"),
    }[view]();
  }

  return (
    <Shell staff={staff} active="bookings">
      <div className="page wide">
        <h1><Decode>Bookings</Decode></h1>
        <form className="card search inline" action="/staff/bookings">
          <label>Booking code, phone or name<input name="q" defaultValue={q} autoComplete="off" /></label>
          <button className="primary">Find booking</button>
        </form>
        <Filters label="Filter bookings" base="/staff/bookings" options={views} active={q ? null : view} />
        <p className="muted"><CountUp value={found.length} /> {q ? "matching your search" : "shown"}</p>
        <List key={q || view} rows={found} perPage={8} columns fill when={!q && view === "pickups" ? "pick_at" : undefined}
          empty={q ? "No booking matches. Type at least 3 characters." : "Nothing here."} />
      </div>
    </Shell>
  );
}
