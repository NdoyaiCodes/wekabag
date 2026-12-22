import { notFound } from "next/navigation";
import { cityOf, mapLink } from "@/lib/cities";
import { settle } from "@/lib/payments";
import { db, readToken, siteUrl } from "@/lib/server";
import { dayAndTime, hourOf, hoursText, ksh, sceneFor, time, type Opening } from "@/lib/stats";
import Front from "../../front";
import MoreTime from "../../more-time";
import Qr from "../../qr";
import Reveal from "../../staff/reveal";
import { extend } from "./actions";
import Cancel from "./cancel";
import PayButtons from "./pay-buttons";
import Timer from "./timer";

export const metadata = { title: "Your booking: Wekabag" };

type Booking = {
  code: string; status: string; total: number; drop_at: string; pick_at: string;
  hold_expires_at: string; link_version: number; locations: Opening & { name: string; city: string; landmark: string; directions: string }; booking_bags: { id: number }[];
  payments: { status: string; amount: number; method: string; provider_ref: string | null; paid_at: string | null }[];
  refunds: { amount: number; method: string; reference: string; created_at: string }[];
};
const bookingStates: Record<string, string> = {
  held: "Waiting for payment", confirmed: "Confirmed", stored: "Bags with us", collected: "Collected",
  cancelled: "Cancelled", expired: "Hold ended", no_show: "Did not arrive", exception: "We will contact you",
};
const ways: Record<string, string> = { mpesa: "M-Pesa", airtel: "Airtel Money", card: "Card", cash: "Cash", location: "At the shop", online: "Online", provider: "By the payment provider" };

export default async function BookingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = readToken(token);
  if (!link) notFound();
  const load = async () =>
    (await db<Booking[]>(
      `bookings?id=eq.${link.id}&select=code,status,total,drop_at,pick_at,hold_expires_at,link_version,locations(name,city,landmark,directions,opens_at,closes_at,closed_weekdays),booking_bags(id),payments(status,amount,method,provider_ref,paid_at),refunds(amount,method,reference,created_at)`,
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

  const now = Date.now();
  const sum = (status: string) => booking.payments.reduce((n, p) => n + (p.status === status ? p.amount : 0), 0);
  const { status } = booking;
  const held = status === "held" && Date.parse(booking.hold_expires_at) > now;
  const lapsed = status === "expired" || (status === "held" && !held);
  const going = status === "confirmed" || status === "stored";
  const { owed, late } = held || going ? await db<{ owed: number; late: number }>("rpc/booking_owed", { p_booking: link.id }) : { owed: 0, late: 0 };
  const overdue = status === "stored" && Date.parse(booking.pick_at) < now;
  const grace = Date.parse(booking.pick_at) + 9e5; // 15 free minutes before the late charge starts
  const checking = owed > 0 && booking.payments.some((p) => p.status === "pending" && p.provider_ref);

  // D2: cancelling in the last hour before drop-off keeps 50 KSh of what was paid
  const fee = now > Date.parse(booking.drop_at) - 36e5 ? Math.min(50, sum("paid")) : 0;
  const back = sum("paid") - fee;
  const cancelNote = back > 0 ? ` ${ksh(back)} will be sent back to you.${fee ? ` ${ksh(fee)} is kept, because it is less than an hour before drop-off.` : ""}` : fee ? ` ${ksh(fee)} is kept, because it is less than an hour before drop-off.` : "";
  const paidIn = booking.payments.filter((p) => ["paid", "refund_due", "refunded"].includes(p.status));
  const payment = owed > 0 ? `${ksh(owed)} still to pay` : sum("refund_due") ? `${ksh(sum("refund_due"))} to be sent back` : sum("paid") ? "Paid" : "Nothing paid";

  const photo = cityOf(booking.locations.city).photos[sceneFor(hourOf(now))];
  return (
    <Front className="split">
      <h1>Booking <span className="asis">{booking.code}</span></h1>
      <p className="states"><span>Booking: <strong>{bookingStates[status] ?? status}</strong></span><span>Payment: <strong>{payment}</strong></span></p>

      {status === "confirmed" && <p className="notice">Booking confirmed. {sum("paid") ? `${ksh(sum("paid"))} received (test).` : "You can pay now or at the shop."}</p>}
      {status === "stored" && !overdue && <p className="notice">Your bags are safe with us until {dayAndTime(booking.pick_at)}.</p>}
      {overdue && (late
        ? <p className="hold">Your pick-up time has passed. The late charge is {ksh(late)} so far and grows each hour until you collect.</p>
        : <p className="hold">Your pick-up time has passed. Collect by {time(new Date(grace).toISOString())} and there is no extra charge.</p>)}
      {status === "collected" && <p className="notice">Collected. Thank you for using Wekabag. This ticket no longer works.</p>}
      {status === "no_show" && <p className="hold">You did not arrive, so your space was released. Still on your way? Show this page at the shop and they will help you.</p>}
      {status === "exception" && <p className="hold">Your payment arrived after your hold ended and the space had been taken. We will contact you, and your money will be sent back if we can't find you a space.</p>}
      {status === "cancelled" && <p className="notice">Booking cancelled. <a href="/book">Book again</a></p>}
      {sum("refund_due") > 0 && <p className="hold">{ksh(sum("refund_due"))} is waiting to be sent back to you.</p>}
      {sum("refunded") > 0 && <p className="notice">{ksh(sum("refunded"))} has been sent back to you.</p>}
      {held && <Timer until={booking.hold_expires_at} />}
      {checking && <p className="notice">We have not heard about your payment yet. If you already paid, reload this page in a minute before paying again.</p>}
      {held && sum("failed") > 0 && <p className="error">The last payment did not go through. You can try again.</p>}
      {lapsed && <p className="hold">Your hold has ended and the space was released. <a href="/book">Book again</a></p>}

      <div className="cols">
        <div>
          {going && (
            <section className="card ticket">
              <h2>Your ticket</h2>
              <Qr text={`${siteUrl()}/staff/b/${booking.code}`} label={`Ticket for booking ${booking.code}`} />
              <p className="num">{booking.code}</p>
              <p className="muted">Show this at the shop. Keep this page&apos;s link private.</p>
            </section>
          )}
          {owed > 0 && (
            <section className="card">
              <h2>To pay: <span className="num">{ksh(owed)}</span></h2>
              {late > 0 && <p className="muted">Includes a late charge of {ksh(late)}.</p>}
              <PayButtons token={token} label={held ? "Pay with M-Pesa or card" : "Pay now"} shop={held} />
              {going && <p className="muted">Or pay at the shop.</p>}
            </section>
          )}
          {((going && now < grace) || held) && (
            <section className="card change">
              <Reveal name="change" label={held ? "Changed your mind?" : "Change this booking"}>
                <div className="changes">
                  {going && <MoreTime pick={booking.pick_at} change={extend.bind(null, token)} />}
                  {(held || (status === "confirmed" && now < Date.parse(booking.drop_at))) && <Cancel token={token} note={cancelNote} />}
                </div>
              </Reveal>
            </section>
          )}
        </div>

        <div>
          <section className="card">
            <div className="place-photo">
              {/* eslint-disable-next-line @next/next/no-img-element -- already sized for the screen */}
              <img src={`/photos/${photo.file}.jpg`} data-grade={photo.grade} alt="" />
            </div>
            <h2>{booking.locations.name}, {booking.locations.city}</h2>
            <ul>
              <li><span>Drop-off</span><strong>{dayAndTime(booking.drop_at)}</strong></li>
              <li><span>Pick-up</span><strong>{dayAndTime(booking.pick_at)}</strong></li>
              <li><span>Bags</span><strong>{booking.booking_bags.length}</strong></li>
              <li><span>Price</span><strong className="price">{ksh(booking.total)}</strong></li>
            </ul>
          </section>
          {(paidIn.length > 0 || booking.refunds.length > 0) && (
            <section className="card receipt">
              <h2>Receipt</h2>
              <ul>
                {paidIn.map((p, i) => <li key={`p${i}`}><span>{p.paid_at ? dayAndTime(p.paid_at) : "Paid"} · {ways[p.method] ?? p.method}</span><strong>{ksh(p.amount)}</strong></li>)}
                {booking.refunds.map((r, i) => <li key={`r${i}`}><span>Sent back {dayAndTime(r.created_at)} · {ways[r.method] ?? r.method} · ref {r.reference}</span><strong>−{ksh(r.amount)}</strong></li>)}
              </ul>
              <p className="muted">Wekabag test mode: no real money. Print this page to keep a copy.</p>
            </section>
          )}
          <section className="card">
            <h2>How to find us</h2>
            <p>{booking.locations.directions}</p>
            <p className="muted">Open {hoursText(booking.locations)}</p>
            <a className="secondary" href={mapLink(booking.locations)} target="_blank" rel="noopener noreferrer">Open map directions</a>
          </section>
        </div>
      </div>
    </Front>
  );
}
