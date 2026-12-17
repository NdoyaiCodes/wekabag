import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { csv, fieldTime, paid, type Booking } from "@/lib/stats";
import { currentShop, SELECT } from "../../data";

type Row = Booking & { phone: string };
const PAGE = 1000; // the most the database hands over at once

// customer names and phones leave the system here, so: owner only
export async function GET() {
  const staff = await requireStaff();
  if (staff.role !== "owner") return new Response("Owner only", { status: 403 });
  const shop = await currentShop();
  const rows: Row[] = [];
  for (let more = true; more;) {
    const next = await db<Row[]>(`bookings?location_id=eq.${shop.id}&${SELECT},phone&order=drop_at.desc,code&limit=${PAGE}&offset=${rows.length}`);
    rows.push(...next);
    more = next.length === PAGE;
  }
  const clock = (at: string) => fieldTime(at).replace("T", " ");
  const body = csv([
    ["Code", "Name", "Phone", "Status", "Drop-off (Nairobi)", "Pick-up (Nairobi)", "Bags", "Total KSh", "Paid KSh"],
    ...rows.map((b) => [b.code, b.customer_name, b.phone, b.status, clock(b.drop_at), clock(b.pick_at), b.booking_bags.length, b.total, paid(b)]),
  ]);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wekabag-shop-${shop.id}-bookings.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
