import Link from "next/link";
import { db, linkToken, siteUrl } from "@/lib/server";
import { freeTags, reminderLink, type Opening } from "@/lib/stats";
import CountUp from "./count-up";
import Decode from "./decode";
import Copy from "./copy";
import { shops } from "./data";
import PaySheet from "./b/[code]/pay-sheet";
import Step from "./b/[code]/step";
import { promptsReady } from "@/lib/payments";

type Booking = {
  id: string; code: string; status: string; customer_name: string; phone: string; message_consent: boolean;
  drop_at: string; pick_at: string; total: number; hold_expires_at: string; link_version: number;
  booking_bags: { id: number; tag: string | null; bag_sizes: { name: string } }[];
  location_id: number; locations: { name: string; city: string };
  events: { action: string; created_at: string }[];
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));

/** One booking and its next counter step. Callers must have run requireStaff(). Null means no such booking. */
export default async function Details({ code }: { code: string }) {
  if (!/^[0-9A-F]{8}$/.test(code)) return null;
  const [booking] = await db<Booking[]>(
    `bookings?code=eq.${code}&select=id,location_id,code,status,customer_name,phone,message_consent,drop_at,pick_at,total,hold_expires_at,link_version,locations(name,city),booking_bags(id,tag,bag_sizes(name)),events(action,created_at)`,
  );
  if (!booking) return null;
  const { owed, late } = await db<{ owed: number; late: number }>("rpc/booking_owed", { p_booking: booking.id });

  const shop = (await shops()).find((s) => s.id === booking.location_id)!;
  const tags = booking.status === "confirmed" ? freeTags(
    (await db<{ booking_bags: { tag: string | null }[] }[]>(`bookings?location_id=eq.${booking.location_id}&status=eq.stored&select=booking_bags(tag)`))
      .flatMap((b) => b.booking_bags.map((bag) => bag.tag)), booking.booking_bags.length) : [];
  // just after check-in the next job is the thank-you message, not handing the bags back
  const arrived = booking.events.find((e) => e.action === "checked_in");
  const fresh = booking.status === "stored" && !!arrived && Date.now() - Date.parse(arrived.created_at) < 15 * 6e4;

  const held = booking.status === "held" && Date.parse(booking.hold_expires_at) > Date.now();
  const collected = booking.events.find((e) => e.action === "checked_out");
  const state =
    booking.status === "held" ? (held ? "Waiting for payment" : "Hold ran out: not a valid ticket")
    : booking.status === "confirmed" ? "Ready to check in"
    : booking.status === "stored" ? "Bags in storage"
    : booking.status === "collected" ? `Already collected${collected ? ` on ${when(collected.created_at)}` : ""}`
    : `Not a valid ticket: booking ${booking.status.replace("_", " ")}`;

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
      {owed > 0 && (held || booking.status === "confirmed" || booking.status === "stored") ? (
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
          <Step code={code} step="out" label="Hand bags over" quiet={fresh}
            confirm={`Give ${booking.customer_name} the bags with tags ${booking.booking_bags.map((bag) => bag.tag ?? "none").join(", ")}? This cannot be undone.`} />
        </>
      ) : null}

      {(booking.status === "confirmed" || booking.status === "stored") && (
        <p className="muted">
          Customer&apos;s ticket:{" "}
          <a href={`${siteUrl()}/booking/${linkToken(booking.id, booking.link_version)}`}>open ticket page</a>
        </p>
      )}
      {!booking.message_consent ? <p className="muted">This customer did not agree to messages. Call them instead.</p> : !fresh && <Link className="secondary" href={`/staff/messages?b=${code}`}>Message customer</Link>}
      {booking.status === "stored" && Date.parse(booking.pick_at) < Date.now() && <Contact booking={booking} shop={shop} />}
      </div>
    </div>
  );
}

/** Messages need the customer's permission; without it, staff can still call. */
function Contact({ booking, shop }: { shop: Opening; booking: { customer_name: string; phone: string; pick_at: string; message_consent: boolean } }) {
  return booking.message_consent ? (
    <a className="secondary" href={reminderLink(booking, shop)} target="_blank" rel="noopener noreferrer">Remind on WhatsApp</a>
  ) : (
    <a className="secondary" href={`tel:${booking.phone}`}>Call customer</a>
  );
}
