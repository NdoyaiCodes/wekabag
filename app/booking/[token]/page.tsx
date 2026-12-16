import { notFound } from "next/navigation";
import { db, readToken } from "@/lib/server";
import Timer from "./timer";

export const metadata = { title: "Your booking: Wekabag" };

type Booking = {
  code: string; status: string; total: number; drop_at: string; pick_at: string;
  hold_expires_at: string; link_version: number; booking_bags: { id: number }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const link = readToken((await params).token);
  if (!link) notFound();
  const [booking] = await db<Booking[]>(
    `bookings?id=eq.${link.id}&select=code,status,total,drop_at,pick_at,hold_expires_at,link_version,booking_bags(id)`,
  );
  if (!booking || booking.link_version !== link.version) notFound();

  return (
    <main>
      <p className="logo">wekabag</p>
      <h1>Booking {booking.code}</h1>
      {booking.status === "held" && <Timer until={booking.hold_expires_at} />}
      <ul>
        <li><span>Drop-off</span><strong>{when(booking.drop_at)}</strong></li>
        <li><span>Pick-up</span><strong>{when(booking.pick_at)}</strong></li>
        <li><span>Bags</span><strong>{booking.booking_bags.length}</strong></li>
        <li><span>Total</span><strong className="price">KSh {booking.total}</strong></li>
      </ul>
      <p className="muted">Payment is being built next.</p>
    </main>
  );
}
