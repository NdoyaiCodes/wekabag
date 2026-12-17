import { db } from "@/lib/server";
import Front from "../front";
import BookingForm, { type BagSize, type Shop } from "./form";

export const metadata = { title: "Book: Wekabag" };

export default async function Book({ searchParams }: { searchParams: Promise<{ city?: string; shop?: string }> }) {
  const { city, shop } = await searchParams;
  const [sizes, shops] = await Promise.all([
    db<BagSize[]>("bag_sizes?select=id,name,hourly_price,location_id&order=id"),
    db<Shop[]>("locations?select=id,name,city,address,day_hours,opens_at,closes_at,closed_weekdays&order=id"),
  ]);
  const first = shops.find((s) => String(s.id) === shop) ?? shops.find((s) => s.city === city) ?? shops[0];
  return (
    <Front className="split">
      <div>
        <h1>Book a space for your bags</h1>
        <p className="muted">Please use made-up details: this is a demo.</p>
      </div>
      <BookingForm sizes={sizes} shops={shops} first={first.id} />
    </Front>
  );
}
