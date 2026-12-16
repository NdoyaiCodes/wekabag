import { dayAndTime, paid, type Booking } from "@/lib/stats";
import Paged from "./paged";

export default function List({ rows, when = "drop_at", empty = "Nothing here.", perPage = 3, columns }: {
  rows: Booking[]; when?: "drop_at" | "pick_at"; empty?: string; perPage?: number; columns?: boolean;
}) {
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  return (
    <Paged
      perPage={perPage}
      columns={columns}
      items={rows.map((row) => ({
        key: row.code,
        href: `/staff/b/${row.code}`,
        title: row.customer_name,
        detail: `${row.locations ? `${row.locations.name} · ` : ""}${row.code} · ${row.booking_bags.length} ${row.booking_bags.length === 1 ? "bag" : "bags"} · ${row.status.replace("_", " ")} · ${paid(row) >= row.total ? "Paid" : "Not paid"}`,
        right: dayAndTime(row[when]),
      }))}
    />
  );
}
