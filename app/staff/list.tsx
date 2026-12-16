import Link from "next/link";
import { paid, type Booking } from "@/lib/stats";
import { dayAndTime } from "./data";

export default function List({ rows, when = "drop_at", empty = "Nothing here." }: {
  rows: Booking[]; when?: "drop_at" | "pick_at"; empty?: string;
}) {
  if (rows.length === 0) return <p className="muted">{empty}</p>;
  return (
    <ul>
      {rows.map((row) => (
        <li key={row.code} className="rowlink">
          <span>
            <strong><Link href={`/staff/b/${row.code}`}>{row.customer_name}</Link></strong>
            <span className="muted">
              {row.code} · {row.booking_bags.length} {row.booking_bags.length === 1 ? "bag" : "bags"} ·{" "}
              {row.status.replace("_", " ")} · {paid(row) >= row.total ? "Paid" : "Not paid"}
            </span>
          </span>
          <span className="price">{dayAndTime(row[when])}</span>
        </li>
      ))}
    </ul>
  );
}
