import Link from "next/link";
import type { Booking } from "@/lib/stats";

/** One square per space. A filled square opens that customer's booking. */
export default function Shelf({ stored, space, total }: { stored: Booking[]; space: Map<number, number>; total: number }) {
  const taken = stored.flatMap((b) =>
    b.booking_bags.flatMap((bag) =>
      Array.from({ length: space.get(bag.bag_size_id) ?? 1 }, () => ({ code: b.code, label: `${b.customer_name}, tag ${bag.tag ?? "none"}` })),
    ),
  );
  return (
    <div className="shelf">
      {Array.from({ length: total }, (_, i) =>
        taken[i] ? (
          <Link key={i} href={`/staff/b/${taken[i].code}`} className="f" aria-label={taken[i].label} title={taken[i].label} />
        ) : (
          <i key={i} />
        ),
      )}
    </div>
  );
}
