import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { csv, paid, type Booking } from "@/lib/stats";
import { currentShop, SELECT } from "../../data";

// customer names and phones leave the system here, so: owner only
export async function GET() {
  const staff = await requireStaff();
  if (staff.role !== "owner") return new Response("Owner only", { status: 403 });
  const shop = await currentShop();
  const rows = await db<(Booking & { phone: string })[]>(`bookings?location_id=eq.${shop.id}&${SELECT},phone&order=drop_at.desc&limit=1000`);
  const body = csv([
    ["Code", "Name", "Phone", "Status", "Drop-off (UTC)", "Pick-up (UTC)", "Bags", "Total KSh", "Paid KSh"],
    ...rows.map((b) => [b.code, b.customer_name, b.phone, b.status, b.drop_at, b.pick_at, b.booking_bags.length, b.total, paid(b)]),
  ]);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="wekabag-shop-${shop.id}-bookings.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
