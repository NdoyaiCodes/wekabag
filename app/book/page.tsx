import { db } from "@/lib/server";
import { hoursText, type Opening } from "@/lib/stats";
import BookingForm, { type BagSize } from "./form";

export const metadata = { title: "Book: Wekabag" };

export default async function Book() {
  const [sizes, [shop]] = await Promise.all([
    db<BagSize[]>("bag_sizes?select=id,name,hourly_price&location_id=eq.1&order=id"),
    db<Opening[]>("locations?id=eq.1&select=opens_at,closes_at,closed_weekdays"),
  ]);
  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Book a space for your bags</h1>
      <p className="muted">Open {hoursText(shop)}, Nairobi time. Please use made-up details: this is a demo.</p>
      <BookingForm sizes={sizes} />
    </main>
  );
}
