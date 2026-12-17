import { requireStaff } from "@/lib/staff";
import { dayKey, inOrder, overdue, pickingUp, unpaid } from "@/lib/stats";
import CountUp from "../count-up";
import Decode from "../decode";
import { load } from "../data";
import Filters from "../filters";
import List from "../list";
import LookUp from "./look-up";
import Shell from "../shell";

export const metadata = { title: "Bookings: Wekabag", robots: { index: false } };

const views = { all: "All", arriving: "Arriving", stored: "Stored", pickups: "Picking up", overdue: "Overdue", unpaid: "Unpaid", collected: "Collected" };

export default async function Bookings({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const staff = await requireStaff();
  const params = await searchParams;
  const view = (params.view && Object.hasOwn(views, params.view) ? params.view : "all") as keyof typeof views;
  const { now, rows, open } = await load();
  const today = dayKey(now);
  const found = {
    all: () => inOrder(rows, now),
    arriving: () => open.filter((b) => b.status === "confirmed" && dayKey(b.drop_at) === today),
    stored: () => open.filter((b) => b.status === "stored"),
    pickups: () => open.filter((b) => pickingUp(b, now)).sort((a, b) => Date.parse(a.pick_at) - Date.parse(b.pick_at)),
    overdue: () => open.filter((b) => overdue(b, now)),
    unpaid: () => inOrder(open.filter((b) => unpaid(b, now)), now),
    collected: () => rows.filter((b) => b.status === "collected"),
  }[view]();

  return (
    <Shell staff={staff} active="bookings">
      <div className="page wide">
        <h1><Decode>Bookings</Decode></h1>
        <LookUp key={view}>
          <Filters label="Filter bookings" base="/staff/bookings" options={views} active={view} />
          <p className="muted"><CountUp value={found.length} /> shown</p>
          <List rows={found} perPage={8} columns fill when={view === "pickups" ? "pick_at" : undefined} />
        </LookUp>
      </div>
    </Shell>
  );
}
