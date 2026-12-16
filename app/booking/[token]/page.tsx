import { notFound } from "next/navigation";
import { mapLink } from "@/lib/cities";
import { settle } from "@/lib/payments";
import { db, readToken, siteUrl } from "@/lib/server";
import Qr from "../../qr";
import PayButtons from "./pay-buttons";
import Timer from "./timer";

export const metadata = { title: "Your booking: Wekabag" };

type Booking = {
  code: string; status: string; total: number; drop_at: string; pick_at: string;
  hold_expires_at: string; link_version: number; locations: { name: string; city: string; landmark: string; directions: string }; booking_bags: { id: number }[];
  payments: { status: string; method: string; provider_ref: string | null }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = readToken(token);
  if (!link) notFound();
  const load = async () =>
    (await db<Booking[]>(
      `bookings?id=eq.${link.id}&select=code,status,total,drop_at,pick_at,hold_expires_at,link_version,locations(name,city,landmark,directions),booking_bags(id),payments(status,method,provider_ref)`,
    ))[0];
  let booking = await load();
  if (!booking || booking.link_version !== link.version) notFound();

  // coming back from Pesapal, or reloading: ask Pesapal about anything still waiting
  const waiting = booking.payments.filter((p) => p.status === "pending" && p.provider_ref);
  if (waiting.length) {
    const checks = await Promise.allSettled(waiting.map((p) => settle(p.provider_ref!)));
    if (checks.some((c) => c.status === "rejected")) console.error("Payment check failed");
    booking = await load();
  }

  const has = (status: string) => booking.payments.some((p) => p.status === status);
  const held = booking.status === "held" && Date.parse(booking.hold_expires_at) > Date.now();
  const lapsed = booking.status === "expired" || (booking.status === "held" && !held);

  return (
    <main>
      <a className="logo" href="/">wekabag</a>
      <h1>Booking {booking.code}</h1>

      {booking.status === "confirmed" && (
        <p className="notice">
          <strong>Booking confirmed.</strong> {has("paid") ? "Payment received (test)." : `Pay KSh ${booking.total} at the shop.`}
        </p>
      )}
      {has("refund_due") && <p className="error">A payment could not be applied to this booking. It is marked for a refund.</p>}
      {held && <Timer until={booking.hold_expires_at} />}
      {booking.status !== "confirmed" && has("pending") && (
        <p className="notice">
          Pesapal has not confirmed a payment yet. If you already paid, reload this page in a minute before paying again.
        </p>
      )}
      {held && has("failed") && <p className="error">The last payment did not go through. You can try again.</p>}
      {lapsed && (
        <p className="hold">
          Your hold has ended and the space was released. <a href="/book">Book again</a>
        </p>
      )}

      {(booking.status === "confirmed" || booking.status === "stored") && (
        <section>
          <h2>Your ticket</h2>
          <Qr text={`${siteUrl()}/staff/b/${booking.code}`} label={`Ticket for booking ${booking.code}`} />
          <p className="muted">Show this at the shop, or give the code {booking.code}. Keep this page&apos;s link private.</p>
        </section>
      )}
      {booking.status === "stored" && <p className="notice">Your bags are with us.</p>}
      {booking.status === "collected" && <p className="notice">Collected. This ticket no longer works.</p>}

      <ul>
        <li><span>Shop</span><strong>{booking.locations.name}, {booking.locations.city}</strong></li>
        <li><span>Drop-off</span><strong>{when(booking.drop_at)}</strong></li>
        <li><span>Pick-up</span><strong>{when(booking.pick_at)}</strong></li>
        <li><span>Bags</span><strong>{booking.booking_bags.length}</strong></li>
        <li><span>Total</span><strong className="price">KSh {booking.total}</strong></li>
      </ul>

      <section>
        <h2>How to find us</h2>
        <p>{booking.locations.directions}</p>
        <p><a href={mapLink(booking.locations)} target="_blank" rel="noopener noreferrer">Open map directions</a></p>
      </section>

      {held && <PayButtons token={token} />}
    </main>
  );
}
