import { dayAndTime, overdue, owes, paid, type Booking } from "@/lib/stats";
import Paged from "./paged";

const states: Record<string, string> = {
  held: "waiting for payment", confirmed: "booked", stored: "in storage", collected: "collected", cancelled: "cancelled", no_show: "did not arrive",
};

export default function List({ rows, when, empty = "Nothing here.", perPage = 3, columns, fill }: {
  rows: Booking[]; when?: "drop_at" | "pick_at"; empty?: string; perPage?: number; columns?: boolean; fill?: boolean;
}) {
  const now = Date.now();
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  return (
    <Paged
      perPage={perPage}
      columns={columns}
      fill={fill}
      items={rows.map((row) => ({
        key: row.code,
        href: `/staff/b/${row.code}`,
        title: row.customer_name,
        detail: `${row.locations ? `${row.locations.name} · ` : ""}${row.code} · ${row.booking_bags.length} ${row.booking_bags.length === 1 ? "bag" : "bags"} · ${states[row.status] ?? row.status}${!owes(row, now) && paid(row) ? " · Paid" : ""}`,
        alert: owes(row, now) ? `Owes KSh ${owes(row, now).toLocaleString("en-GB")}` : undefined,
        // bags that are here matter by when they leave, everything else by when it comes
        ...((when ?? (row.status === "stored" ? "pick_at" : "drop_at")) === "pick_at"
          ? { label: overdue(row, now) ? "Pick-up was" : "Pick-up", right: dayAndTime(row.pick_at) }
          : { label: "Drop-off", right: dayAndTime(row.drop_at) }),
      }))}
    />
  );
}
