import Link from "next/link";
import { db, linkToken, siteUrl } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { freeTags, ksh } from "@/lib/stats";
import MoreTime from "../more-time";
import CountUp from "./count-up";
import Decode from "./decode";
import Copy from "./copy";
import { currentShop } from "./data";
import GoShop from "./go-shop";
import { MarkRead } from "./marks";
import { moreTime } from "./b/[code]/actions";
import PaySheet from "./b/[code]/pay-sheet";
import Step from "./b/[code]/step";
import Reveal from "./reveal";
import { promptsReady } from "@/lib/payments";

type Booking = {
  id: string; code: string; status: string; customer_name: string; phone: string; message_consent: boolean;
  drop_at: string; pick_at: string; total: number; hold_expires_at: string; link_version: number; late_read_at: string | null;
  payments: { status: string; amount: number }[];
  booking_bags: { id: number; tag: string | null; bag_sizes: { name: string } }[];
  location_id: number; locations: { name: string; city: string };
  events: { action: string; created_at: string }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));

/** One booking and its next counter step. Null means no such booking. */
export default async function Details({ code }: { code: string }) {
  const staff = await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code)) return null;
  const [booking] = await db<Booking[]>(
    `bookings?code=eq.${code}&select=id,location_id,code,status,customer_name,phone,message_consent,drop_at,pick_at,total,hold_expires_at,link_version,late_read_at,payments(status,amount),locations(name,city),booking_bags(id,tag,bag_sizes(name)),events(action,created_at)`,
  );
  if (!booking) return null;
  const { owed, late } = await db<{ owed: number; late: number }>("rpc/booking_owed", { p_booking: booking.id });

  const now = Date.now();
  const elsewhere = (await currentShop()).id !== booking.location_id;
  const tags = booking.status === "confirmed" ? freeTags(
    (await db<{ booking_bags: { tag: string | null }[] }[]>(`bookings?location_id=eq.${booking.location_id}&status=eq.stored&select=booking_bags(tag)`))
      .flatMap((b) => b.booking_bags.map((bag) => bag.tag)), booking.booking_bags.length) : [];
  // just after check-in the next job is the thank-you message, not handing the bags back
  const arrived = booking.events.find((e) => e.action === "checked_in");
  const fresh = booking.status === "stored" && !!arrived && Date.now() - Date.parse(arrived.created_at) < 15 * 6e4;

  const going = booking.status === "confirmed" || booking.status === "stored";
  const refund = booking.payments.reduce((n, p) => n + (p.status === "refund_due" ? p.amount : 0), 0);
  const overdue = booking.status === "stored" && Date.parse(booking.pick_at) < Date.now();
  const held = booking.status === "held" && Date.parse(booking.hold_expires_at) > Date.now();
  const collected = booking.events.find((e) => e.action === "checked_out");
  const state =
    booking.status === "held" ? (held ? "Waiting for payment" : "Hold ran out: not a valid ticket")
    : booking.status === "confirmed" ? (now - Date.parse(booking.drop_at) > 36e5 ? "Did not arrive yet" : "Ready to check in")
    : booking.status === "stored" ? "Bags in storage"
    : booking.status === "collected" ? `Already collected${collected ? ` on ${when(collected.created_at)}` : ""}`
    : booking.status === "no_show" ? "Did not arrive"
    : `Not a valid ticket: booking ${booking.status}`;

  return (
    <div className="details">
      <div>
      <h1><Decode>{booking.customer_name}</Decode></h1>
      <p className="notice"><strong>{state}</strong></p>

      <ul>
        <li><span>Code</span><Copy text={booking.code} label="booking code" /></li>
        <li><span>Shop</span><strong>{booking.locations.name}, {booking.locations.city}</strong></li>
        <li><span>Phone</span><strong><CountUp value={booking.phone} /></strong></li>
        <li><span>Drop-off</span><strong><CountUp value={when(booking.drop_at)} /></strong></li>
        <li><span>Pick-up</span><strong><CountUp value={when(booking.pick_at)} /></strong></li>
        {late > 0 && <li><span>Late charge</span><strong className="error">KSh <CountUp value={late} /></strong></li>}
        {booking.booking_bags.map((bag, i) => (
          <li key={bag.id}><span><CountUp value={`Bag ${i + 1}: ${bag.bag_sizes.name}`} /></span><strong>{bag.tag && <CountUp value={`Tag ${bag.tag}`} />}</strong></li>
        ))}
      </ul>
      </div>

      <div>
      {refund > 0 && <p className="hold">To send back: <strong>{ksh(refund)}</strong></p>}
      {refund > 0 && (staff.role === "owner" ? (
        <Step code={code} step="refund" label="Mark as refunded" yes="Yes, it is sent" confirm={`Have you already sent ${ksh(refund)} back to ${booking.customer_name}? This only records it. No money moves from here.`}>
          <input type="hidden" name="amount" value={refund} />
        </Step>
      ) : <p className="muted">The owner sends refunds.</p>)}
      {elsewhere && (held || going) ? (
        <>
          <p className="hold"><strong>Wrong shop.</strong> These bags belong at {booking.locations.name}, {booking.locations.city}.</p>
          <GoShop id={booking.location_id} name={booking.locations.name} />
          <p className="muted">Or send the customer there: <Link href="/staff/locations">directions</Link></p>
        </>
      ) : owed > 0 && (held || booking.status === "confirmed" || booking.status === "stored") ? (
        <>
          <p className="hold">Still to pay: <strong>KSh <CountUp value={owed} /></strong></p>
          <PaySheet code={code} owed={owed} phone={booking.phone} prompts={promptsReady()} />
        </>
      ) : booking.status === "confirmed" ? (
        <Step code={code} step="in" label="Check bags in">
          <p className="muted">These are the next free tags. Change them if you use others.</p>
          {booking.booking_bags.map((bag, i) => (
            <label key={bag.id}>
              <CountUp value={`Tag for bag ${i + 1} (${bag.bag_sizes.name})`} />
              <input name={`tag-${bag.id}`} required maxLength={20} autoComplete="off" defaultValue={tags[i]} />
            </label>
          ))}
        </Step>
      ) : booking.status === "stored" ? (
        <>
          {fresh && booking.message_consent && <Link className="primary" href={`/staff/messages?b=${code}`}>Message customer</Link>}
          <Step code={code} step="out" label="Hand bags over" yes="Yes, hand over" quiet={fresh}
            confirm={`Give ${booking.customer_name} the bags with tags ${booking.booking_bags.map((bag) => bag.tag ?? "none").join(", ")}? This cannot be undone.`} />
        </>
      ) : booking.status === "no_show" && Date.parse(booking.pick_at) > now ? (
        <Step code={code} step="back" label="They came after all" />
      ) : null}

      {going && (
        <p className="muted">
          Customer&apos;s ticket:{" "}
          <a href={`${siteUrl()}/booking/${linkToken(booking.id, booking.link_version)}`}>open ticket page</a>
        </p>
      )}
      {going && !elsewhere && (booking.status === "confirmed" || now < Date.parse(booking.pick_at) + 36e5) && (
        <div className="change">
          <Reveal name="change" label="Change this booking">
            <div className="changes">
              {now < Date.parse(booking.pick_at) + 36e5 && <MoreTime pick={booking.pick_at} change={moreTime.bind(null, code)} />}
              {booking.status === "confirmed" && now > Date.parse(booking.drop_at) + 18e5 && (
                <Step code={code} step="away" label="Did not arrive" yes="Yes, free the space" quiet
                  confirm={`Free the space kept for ${booking.customer_name}? Anything they paid is kept. You can undo this if they come.`} />
              )}
              {booking.status === "confirmed" && (
                <Step code={code} step="cancel" label="Cancel booking" yes="Yes, cancel it" quiet
                  confirm={`Cancel this booking? This cannot be undone.${booking.payments.some((p) => p.status === "paid") ? " What they paid goes on the refund list." : ""}`} />
              )}
            </div>
          </Reveal>
        </div>
      )}
      {!booking.message_consent ? <p className="muted">This customer did not agree to messages. Call them instead.</p> : !fresh && <Link className="secondary" href={`/staff/messages?b=${code}`}>Message customer</Link>}
      {overdue && <MarkRead code={code} name={booking.customer_name} read={!!booking.late_read_at} />}
      {overdue && !booking.message_consent && <a className="secondary" href={`tel:${booking.phone}`}>Call customer</a>}
      </div>
    </div>
  );
}
