import { dayAndTime, ksh, live, missed, overdue, owes, paid, toRefund, type Booking } from "@/lib/stats";
import { MarkRead } from "./marks";
import Paged from "./paged";
import type { Action } from "./swipe";

const states: Record<string, string> = {
  held: "waiting for payment", confirmed: "booked", stored: "in storage", collected: "collected", cancelled: "cancelled", no_show: "did not arrive", exception: "needs the owner",
};

/** The next job on a booking that is still going, one swipe away. */
function quick(row: Booking, now: number): Action[] {
  if (!live(row, now)) return [];
  const label = missed(row, now) ? "Open" : owes(row, now) ? "Payment" : row.status === "confirmed" ? "Check in" : "Hand over";
  return [
    ...(row.message_consent ? [{ href: `/staff/messages?b=${row.code}`, label: "Message", icon: "chat" as const }] : []),
    { href: `/staff/b/${row.code}`, label, icon: "bag" },
  ];
}

export default function List({ rows, when, empty = "Nothing here.", perPage = 3, columns, fill, read }: {
  rows: Booking[]; when?: "drop_at" | "pick_at"; empty?: string; perPage?: number; columns?: boolean; fill?: boolean; read?: boolean;
}) {
  const now = Date.now();
  return (
    <Paged
      perPage={perPage}
      columns={columns}
      fill={fill}
      empty={empty}
      items={rows.map((row) => ({
        key: row.code,
        actions: quick(row, now),
        href: `/staff/b/${row.code}`,
        title: row.customer_name,
        tool: read === undefined ? undefined : <MarkRead small code={row.code} name={row.customer_name} read={read} />,
        detail: `${row.locations ? `${row.locations.name} · ` : ""}${row.code} · ${row.booking_bags.length} ${row.booking_bags.length === 1 ? "bag" : "bags"} · ${states[row.status] ?? row.status}${!owes(row, now) && paid(row) ? " · Paid" : ""}`,
        alert: toRefund(row) ? `Send back ${ksh(toRefund(row))}` : owes(row, now) ? `Owes ${ksh(owes(row, now))}` : undefined,
        // bags that are here matter by when they leave, everything else by when it comes
        ...((when ?? (row.status === "stored" ? "pick_at" : "drop_at")) === "pick_at"
          ? { label: overdue(row, now) ? "Pick-up was" : "Pick-up", right: dayAndTime(row.pick_at) }
          : { label: "Drop-off", right: dayAndTime(row.drop_at) }),
      }))}
    />
  );
}
