import { db } from "@/lib/server";
import BookingForm, { type BagSize } from "./form";

export const metadata = { title: "Book: Wekabag" };

export default async function Book() {
  const sizes = await db<BagSize[]>("bag_sizes?select=id,name,hourly_price&location_id=eq.1&order=id");
  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Book a space for your bags</h1>
      <p className="muted">Open 07:00 to 22:00, Nairobi time. Please use made-up details: this is a demo.</p>
      <BookingForm sizes={sizes} />
    </main>
  );
}
