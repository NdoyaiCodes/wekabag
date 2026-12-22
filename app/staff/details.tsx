import Link from "next/link";
import { db, linkToken, siteUrl } from "@/lib/server";
import { requireStaff, worksAt } from "@/lib/staff";
import { freeTags, ksh, onShelf, shelfUse, type Booking as Row } from "@/lib/stats";
import MoreTime from "../more-time";
import CountUp from "./count-up";
import Copy from "./copy";
import { currentShop, SELECT, sizes } from "./data";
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
  booking_bags: { id: number; tag: string | null; status: string; bag_size_id: number; condition_note: string | null; bag_sizes: { name: string } }[];
  location_id: number; locations: { name: string; city: string };
  events: { action: string; created_at: string }[];
  custody_events: { bag_id: number; action: string; verified_by: string | null; note: string | null; created_at: string; staff_id: string }[];
};

const did = { checked_in: "Checked in", released: "Handed back", noted: "Note added", missing: "Marked missing", found: "Found again" };
const how = { ticket_qr: "ticket QR scanned", id_document: "ID checked", owner_override: "owner override" };

const when = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(iso));

/** One booking and its next counter step. Null means no such booking. */
export default async function Details({ code }: { code: string }) {
  const staff = await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code)) return null;
  const [booking] = await db<Booking[]>(
    `bookings?code=eq.${code}&select=id,location_id,code,status,customer_name,phone,message_consent,drop_at,pick_at,total,hold_expires_at,link_version,late_read_at,payments(status,amount),locations(name,city),booking_bags(id,tag,status,bag_size_id,condition_note,bag_sizes(name)),events(action,created_at),custody_events(bag_id,action,verified_by,note,created_at,staff_id)`,
  );
  if (!booking || !worksAt(staff, booking.location_id)) return null; // another shop's booking is as good as missing
  const { owed, late } = await db<{ owed: number; late: number }>("rpc/booking_owed", { p_booking: booking.id });
  const team = booking.custody_events.length ? await db<{ user_id: string; name: string }[]>("staff?select=user_id,name") : [];
  const who = new Map(team.map((t) => [t.user_id, t.name]));

  const now = Date.now();
  const elsewhere = (await currentShop()).id !== booking.location_id;
  const here = booking.status === "confirmed"
    ? await Promise.all([db<Row[]>(`bookings?location_id=eq.${booking.location_id}&status=eq.stored&${SELECT}`).then(onShelf), sizes(booking.location_id)])
    : null;
  const tags = here ? freeTags(here[0].flatMap((b) => b.booking_bags.map((bag) => bag.tag)), booking.booking_bags.length) : [];
  // when a bag's own shelves are full, staff may put it on a bigger size's shelf instead (never a smaller one)
  const shelves = here ? shelfUse(here[0], here[1]) : [];
  const left = new Map(shelves.map((s) => [s.id, s.left]));
  const own = booking.booking_bags.reduce((m, bag) => m.set(bag.bag_size_id, (m.get(bag.bag_size_id) ?? 0) + 1), new Map<number, number>());
  const bigger = (size: number) => shelves.slice(shelves.findIndex((s) => s.id === size) + 1).filter((s) => s.left > 0);
  const short = (size: number) => (own.get(size) ?? 0) > (left.get(size) ?? 0);
  // just after check-in the next job is the thank-you message, not handing the bags back
  const arrived = booking.events.find((e) => e.action === "checked_in");
  const fresh = booking.status === "stored" && !!arrived && Date.now() - Date.parse(arrived.created_at) < 15 * 6e4;
  // right after bags go back, the next job is the collection message
  const justOut = booking.events.some((e) => (e.action === "checked_out" || e.action === "partly_collected") && Date.now() - Date.parse(e.created_at) < 15 * 6e4);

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
    : booking.status === "exception" ? "Paid after the hold ended, with no room left: call them, then refund"
    : `Not a valid ticket: booking ${booking.status}`;

  return (
    <div className="details">
      <div>
      <h1>{booking.customer_name}</h1>
      <p className="notice"><strong>{state}</strong></p>
      {booking.booking_bags.filter((bag) => bag.condition_note).map((bag) => (
        <p key={bag.id} className="hold"><strong>Note on the {bag.bag_sizes.name.toLowerCase()} bag{bag.tag ? `, tag ${bag.tag}` : ""}:</strong> {bag.condition_note}</p>
      ))}

      <ul>
        <li><span>Code</span><Copy text={booking.code} label="booking code" /></li>
        <li><span>Shop</span><strong>{booking.locations.name}, {booking.locations.city}</strong></li>
        <li><span>Phone</span><strong><CountUp value={booking.phone ?? "Deleted"} /></strong></li>
        <li><span>Drop-off</span><strong><CountUp value={when(booking.drop_at)} /></strong></li>
        <li><span>Pick-up</span><strong><CountUp value={when(booking.pick_at)} /></strong></li>
        {late > 0 && <li><span>Late charge</span><strong className="error">KSh <CountUp value={late} /></strong></li>}
        {booking.booking_bags.map((bag, i) => (
          <li key={bag.id}><span><CountUp value={`Bag ${i + 1}: ${bag.bag_sizes.name}`} /></span><strong>{bag.tag && <CountUp value={`Tag ${bag.tag}${bag.status === "missing" ? ", MISSING" : bag.status === "released" && booking.status === "stored" ? ", handed back" : ""}`} />}</strong></li>
        ))}
      </ul>
      {booking.custody_events.length > 0 && (
        <details className="history">
          <summary>Bag history</summary>
          <ol>
            {[...booking.custody_events].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map((e, i) => (
              <li key={i}>
                <strong>Tag {booking.booking_bags.find((b) => b.id === e.bag_id)?.tag}: {did[e.action as keyof typeof did] ?? e.action}</strong>
                <span className="muted"> {when(e.created_at)} · {who.get(e.staff_id) ?? "former staff"}{e.verified_by ? ` · ${how[e.verified_by as keyof typeof how]}` : ""}</span>
                {e.note && <span className="muted"> · {e.note}</span>}
              </li>
            ))}
          </ol>
        </details>
      )}
      </div>

      <div>
      {refund > 0 && <p className="hold">To send back: <strong>{ksh(refund)}</strong></p>}
      {refund > 0 && (staff.role === "owner" ? (
        <Step code={code} step="refund" label="Mark as refunded" yes="Yes, it is sent" confirm={`Have you already sent ${ksh(refund)} back to ${booking.customer_name}? This only records it. No money moves from here.`}>
          <input type="hidden" name="amount" value={refund} />
          <label>Sent by<select name="method" defaultValue="mpesa"><option value="mpesa">M-Pesa</option><option value="airtel">Airtel Money</option><option value="card">Card</option><option value="cash">Cash</option></select></label>
          <label>Reference, from the M-Pesa message or receipt<input name="reference" required minLength={3} maxLength={60} autoComplete="off" placeholder="QX12AB34CD" /></label>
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
          <label>How many bags did the customer hand over?
            <input name="count" type="number" inputMode="numeric" min={0} max={99} required autoComplete="off" aria-describedby="count-help" />
          </label>
          <p className="muted" id="count-help">Count them yourself. It must match the booking.</p>
          <p className="muted">These are the next free tags. Change them if you use others.</p>
          {booking.booking_bags.map((bag, i) => (
            <label key={bag.id}>
              <CountUp value={`Tag for bag ${i + 1} (${bag.bag_sizes.name})`} />
              <input name={`tag-${bag.id}`} required maxLength={20} autoComplete="off" defaultValue={tags[i]} />
              <input name={`note-${bag.id}`} maxLength={300} autoComplete="off" placeholder="Damage it came with (optional)" aria-label={`Condition of bag ${i + 1}`} />
              {short(bag.bag_size_id) && bigger(bag.bag_size_id).length > 0 && (
                <select name={`shelf-${bag.id}`} defaultValue="" aria-label={`Shelf for bag ${i + 1}`}>
                  <option value="">{bag.bag_sizes.name} shelf (full right now)</option>
                  {bigger(bag.bag_size_id).map((s) => <option key={s.id} value={s.id}>Put on a {s.name.toLowerCase()} shelf ({s.left} free), same price</option>)}
                </select>
              )}
            </label>
          ))}
        </Step>
      ) : booking.status === "stored" ? (
        <>
          <Step code={code} step="out" label="Hand bags over" yes="Hand over the ticked bags" quiet={fresh}
            confirm="Match each tag to the bag in your hand. Untick any bag the customer is leaving for later.">
            <fieldset>
              <legend>Bags to hand over</legend>
              {booking.booking_bags.filter((bag) => bag.status === "stored").map((bag) => (
                <label key={bag.id} className="check"><input type="checkbox" name="bag" value={bag.id} defaultChecked /> Tag {bag.tag} ({bag.bag_sizes.name})</label>
              ))}
            </fieldset>
            <fieldset>
              <legend>How did you check it is them?</legend>
              <label className="check"><input type="radio" name="verified" value="ticket_qr" required /> Scanned their ticket QR code</label>
              <label className="check"><input type="radio" name="verified" value="id_document" /> Checked their ID or passport</label>
              {staff.role === "owner" && <label className="check"><input type="radio" name="verified" value="owner_override" /> Owner override: neither was possible (write why below)</label>}
            </fieldset>
            <label>Note, if anything was unusual (needed for an override)<input name="note" maxLength={300} autoComplete="off" /></label>
          </Step>
          {booking.booking_bags.some((bag) => bag.status === "stored") && (
            <Step code={code} step="missing" label="A bag is not on its shelf" yes="Mark it missing" quiet
              confirm="This marks the bag missing and tells the owner straight away. Look everywhere first.">
              <label>Which bag<select name="bag" required>{booking.booking_bags.filter((bag) => bag.status === "stored").map((bag) => <option key={bag.id} value={bag.id}>Tag {bag.tag} ({bag.bag_sizes.name})</option>)}</select></label>
              <label>Where you looked (optional)<input name="note" maxLength={300} autoComplete="off" /></label>
            </Step>
          )}
          {booking.booking_bags.filter((bag) => bag.status === "missing").map((bag) => (
            <Step key={bag.id} code={code} step="found" label={`Found tag ${bag.tag}`}><input type="hidden" name="bag" value={bag.id} /></Step>
          ))}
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
      {!elsewhere && <Link className="secondary" href={`/staff/incidents?b=${code}`}>Report a problem</Link>}
      {!booking.message_consent ? <p className="muted">This customer did not agree to messages. Call them instead.</p> : <Link className={fresh || justOut ? "primary" : "secondary"} href={`/staff/messages?b=${code}`}>Message customer</Link>}
      {overdue && <MarkRead code={code} name={booking.customer_name} read={!!booking.late_read_at} />}
      {overdue && !booking.message_consent && <a className="secondary" href={`tel:${booking.phone}`}>Call customer</a>}
      </div>
    </div>
  );
}
