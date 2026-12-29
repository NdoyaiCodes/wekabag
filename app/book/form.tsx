"use client";

import { useEffect, useState, useTransition } from "react";
import { messages } from "@/lib/booking";
import Link from "next/link";
import { directionsText, mapLink } from "@/lib/cities";
import { fieldTime, ksh, type Opening } from "@/lib/stats";
import Icon from "../icons";
import { createHold, getQuote, type Quote } from "./actions";

export type BagSize = { id: number; name: string; hourly_price: number; shelves: number; location_id: number };
export type Shop = Opening & {
  id: number; name: string; city: string; address: string; landmark: string; directions: string;
  lat: number; lng: number; total_space: number; day_hours: number; free: number;
};

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const fits: Record<string, string> = { Small: "Daypacks, laptop bags, shopping", Medium: "Backpacks, carry-on trolleys", Large: "Suitcases, hiking packs" };
// shortcut: drawings and largest sizes are fixed for Small, Medium and Large; add them to a size's settings if sizes get renamed
const looks: Record<string, { cm: string; art: React.ReactNode }> = {
  // all three share one scale, so the drawings show how the sizes compare
  Small: { cm: "up to 40 × 30 × 20 cm", art: <><path d="M17 30h14a3 3 0 013 3v17a3 3 0 01-3 3H17a3 3 0 01-3-3V33a3 3 0 013-3z" /><path d="M20 30v-2a4 4 0 018 0v2M18 42h12v6H18z" /></> },
  Medium: { cm: "up to 55 × 40 × 25 cm", art: <><rect x="13" y="22" width="22" height="29" rx="3" /><path d="M20 22v-8h8v8M19 27v19M29 27v19" /><circle cx="17" cy="53" r="1.5" /><circle cx="31" cy="53" r="1.5" /></> },
  Large: { cm: "up to 80 × 55 × 35 cm", art: <><rect x="9" y="12" width="30" height="39" rx="3.5" /><path d="M20 12V7h8v5M16 17v29M24 17v29M32 17v29" /><circle cx="14" cy="53.5" r="1.5" /><circle cx="34" cy="53.5" r="1.5" /></> },
};
const ways = [["mpesa", "M-Pesa"], ["airtel", "Airtel Money"], ["card", "Card"], ["cash", "Cash at the shop"]] as const;
const hours = (shop: Opening) => `${shop.opens_at.slice(0, 5)} – ${shop.closes_at.slice(0, 5)}`;
const clock = (local: string) => local.slice(11, 16);

export type Photo = { file: string; grade: string; scene: string };
export type Sky = { degrees: number; label: string; estimate: boolean };

export default function BookingForm({ sizes: all, shops, first, photos, skies, longest }: {
  sizes: BagSize[]; shops: Shop[]; first: number; photos: Record<string, Photo>; skies: Record<number, Sky>; longest: number;
}) {
  const [shared, setShared] = useState(false);
  const [at, setAt] = useState(first);
  const [look, setLook] = useState("");
  const [drop, setDrop] = useState("");
  const [pick, setPick] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({}); // by size name, so changing shop keeps them
  const [details, setDetails] = useState({ name: "", phone: "", email: "", terms: false, consent: true });
  const [way, setWay] = useState<(typeof ways)[number][0]>("mpesa");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [alert, setAlert] = useState(""); // "1 left" and "just taken", from the live re-check
  const [pending, start] = useTransition();
  const [key] = useState(() => crypto.randomUUID()); // one per booking attempt, so a double tap makes one booking

  const shop = shops.find((s) => s.id === at)!;
  const sizes = all.filter((s) => s.location_id === at);
  const chosen = Object.fromEntries(sizes.map((s) => [s.id, counts[s.name] ?? 0]));
  const count = Object.values(chosen).reduce((a, b) => a + b, 0);
  const ready = drop !== "" && pick !== "" && count > 0;
  const q = look.trim().toLowerCase();
  const here = shops.filter((s) => s.city === shop.city && (!q || `${s.name} ${s.address} ${s.landmark}`.toLowerCase().includes(q)));
  const perHour = sizes.reduce((n, s) => n + s.hourly_price * (chosen[s.id] ?? 0), 0);
  const length = drop && pick ? Math.max(1, Math.ceil((Date.parse(pick) - Date.parse(drop)) / 36e5)) : 0;
  const picked = sizes.filter((s) => chosen[s.id]).map((s) => `${chosen[s.id]} × ${s.name}`).join(", ");
  const total = quote?.total;
  const cash = way === "cash";

  useEffect(() => {
    setQuote(null);
    if (!ready) return;
    let stale = false;
    const wait = setTimeout(() => {
      getQuote({ shop: at, drop, pick, bags: chosen })
        .then((r) => !stale && setQuote(r))
        .catch(() => !stale && setQuote({ error: "bad_request" }));
    }, 400);
    return () => {
      stale = true;
      clearTimeout(wait);
    };
  }, [at, drop, pick, counts, ready]); // eslint-disable-line react-hooks/exhaustive-deps -- `chosen` follows from these

  // re-check every 30 seconds while the page is open, so other people's bookings show up here
  useEffect(() => {
    if (!ready) return;
    const every = setInterval(() => {
      if (document.hidden) return;
      getQuote({ shop: at, drop, pick, bags: chosen }).then((fresh) => {
        setQuote((old) => {
          const size = sizes.find((s) => chosen[s.id] && fresh.left?.[s.id] !== old?.left?.[s.id] && (fresh.left?.[s.id] ?? 2) <= 1);
          if (size) setAlert(fresh.left![size.id] === 1
            ? `Only 1 ${size.name.toLowerCase()} shelf left for your times. Book now to keep it.`
            : `The last ${size.name.toLowerCase()} shelf for your times was just taken. Try other times or another size.`);
          return fresh;
        });
      }).catch(() => null);
    }, 30_000);
    return () => clearInterval(every);
  }, [at, drop, pick, counts, ready]); // eslint-disable-line react-hooks/exhaustive-deps -- `chosen` and `sizes` follow from these
  useEffect(() => setAlert(""), [at, drop, pick, counts]);

  const change = (name: string, by: number) =>
    setCounts((old) => ({ ...old, [name]: Math.min(10, Math.max(0, (old[name] ?? 0) + by)) }));
  const text = (key: "name" | "phone" | "email") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.value });
  const tick = (key: "terms" | "consent") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.checked });

  /** The way there, by the phone's own share sheet or copied when there is none. */
  async function share() {
    const text = directionsText(shop);
    try {
      if (navigator.share) await navigator.share({ title: `Wekabag ${shop.name}`, text });
      else { await navigator.clipboard.writeText(text); setShared(true); setTimeout(() => setShared(false), 2000); }
    } catch { /* closed the share sheet */ }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const result = await createHold({ shop: at, drop, pick, bags: chosen, ...details, pay: cash ? "location" : "online", key });
      if (result?.error) setError(result.error);
    });
  }

  const photo = photos[shop.city];
  const sky = skies[shop.id];
  const wayName = ways.find(([key]) => key === way)![1];
  return (
    <form className="bk" onSubmit={submit}>
      <h1 className="sr-only">Book luggage storage</h1>
      <div className="bkmain">
        <fieldset>
          <legend><i>01</i>{shops.length > 1 ? "Choose a shop" : "Your shop"}<span className="r">{shops.length > 1 ? `${here.length} ${here.length === 1 ? "shop" : "shops"} in ${shop.city}` : shop.city}</span></legend>
          {new Set(shops.map((s) => s.city)).size > 1 && <div className="cities-pick" role="group" aria-label="City">
            {[...new Set(shops.map((s) => s.city))].map((city) => (
              <button key={city} type="button" aria-pressed={city === shop.city} onClick={() => { if (city !== shop.city) { setAt(shops.find((s) => s.city === city)!.id); setLook(""); } }}>{city}</button>
            ))}
          </div>}
          {shops.filter((s) => s.city === shop.city).length > 3 && <input type="search" placeholder="Search shop, street or landmark" aria-label="Search shops" value={look} onChange={(e) => setLook(e.target.value)} />}
          <div className="shoplist" role="radiogroup" aria-label="Shop">
            {here.map((s) => (
              <label key={s.id} className={s.id === at ? "shop on" : "shop"}>
                <input type="radio" name="shop" checked={s.id === at} onChange={() => setAt(s.id)} />
                <span className="name">{s.name}</span>
                <span className="info">{s.address} · near {s.landmark}</span>
                <span className="info">Open {hours(s)}{s.closed_weekdays.length > 0 && ` · closed ${s.closed_weekdays.map((d) => weekdays[d - 1]).join(" and ")}`} · <span className="free">{s.free} free</span></span>
                {s.id === at && <span className="tag ok">Selected</span>}
              </label>
            ))}
            {here.length === 0 && <p className="muted">No shop matches that here.</p>}
          </div>
        </fieldset>

        <fieldset>
          <legend><i>02</i>When<span className="r">Kept for up to {longest === 1 ? "1 day" : `${longest} days`}</span></legend>
          <div className="cells">
            <label>Drop-off<input type="datetime-local" required value={drop} onChange={(e) => setDrop(e.target.value)} /></label>
            <label>Pick-up<input type="datetime-local" required value={pick} min={drop} onChange={(e) => setPick(e.target.value)} /></label>
            <p><span>How long</span><b>{length ? `${length} ${length === 1 ? "hour" : "hours"}` : "—"}</b></p>
          </div>
          <div className="picks" role="group" aria-label="Quick times">
            <button type="button" onClick={() => { const t = fieldTime(Math.ceil((Date.now() + 9e5) / 9e5) * 9e5); setDrop(t); if (!pick || pick <= t) setPick(fieldTime(Date.parse(t + "+03:00") + 3 * 36e5)); }}>Drop off now</button>
            {[[2, "2 hours"], [4, "4 hours"], [24, "1 day"]].map(([h, label]) => (
              <button type="button" key={h} disabled={!drop} onClick={() => setPick(fieldTime(Date.parse(drop + "+03:00") + Number(h) * 36e5))}>Keep {label}</button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend><i>03</i>Your bags<span className="r">Priced for each started hour</span></legend>
          <div className="sizes" role="group" aria-label="Bag size options" tabIndex={0}>
            {sizes.map((size) => {
              const free = quote?.left?.[size.id]; // known once times and bags are chosen
              const atMost = free === undefined ? 10 : free;
              return (
              <div key={size.id} className={`size${chosen[size.id] ? " on" : ""}${free === 0 ? " full" : ""}`} data-size={size.name.toLowerCase()}>
                <div className="size-art">
                  {looks[size.name] && <svg viewBox="0 0 48 56" aria-hidden="true">{looks[size.name].art}</svg>}
                  <span>Bag size</span>
                </div>
                <div className="size-body">
                  <div className="size-head">
                    <b>{size.name}</b>
                    <span className="rate">{ksh(size.hourly_price)}<small> / hr</small></span>
                  </div>
                  <span className="fits">{fits[size.name] ?? ""}</span>
                  {looks[size.name] && <span className="cm">{looks[size.name].cm}</span>}
                  <div className="size-bottom">
                    <span className={`size-stock${free !== undefined && free <= 2 ? " few" : ""}`}>
                      {free === undefined ? "Choose times to check availability" : free === 0 ? "Unavailable for these times" : `${free} available for these times`}
                    </span>
                    <span className="stepper">
                      <button type="button" onClick={() => change(size.name, -1)} aria-label={`Remove a ${size.name} bag`}>−</button>
                      <output aria-label={`${size.name} bags`}>{chosen[size.id]}</output>
                      <button type="button" onClick={() => change(size.name, 1)} disabled={(chosen[size.id] ?? 0) >= atMost} aria-label={`Add a ${size.name} bag`}>+</button>
                    </span>
                  </div>
                </div>
              </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset>
          <legend><i>04</i>Your details</legend>
          <div className="cells two">
            <label>Name<input required maxLength={100} autoComplete="name" value={details.name} onChange={text("name")} /></label>
            <label>Phone<input required type="tel" autoComplete="tel" placeholder="0712 345 678" value={details.phone} onChange={text("phone")} /></label>
            <label>Email (optional)<input type="email" autoComplete="email" value={details.email} onChange={text("email")} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={details.consent} onChange={tick("consent")} /> Send my ticket and updates on WhatsApp</label>
          <label className="check"><input type="checkbox" required checked={details.terms} onChange={tick("terms")} /> I agree to the <Link href="/terms" target="_blank">terms</Link> and am not storing cash, valuables, food that spoils, or anything dangerous or illegal.</label>
        </fieldset>

        <fieldset>
          <legend><i>05</i>How to pay</legend>
          <div className="ways" role="radiogroup" aria-label="How to pay">
            {ways.map(([key, label]) => (
              <label key={key} className={way === key ? "on" : ""}><input type="radio" name="way" checked={way === key} onChange={() => setWay(key)} />{label}</label>
            ))}
          </div>
          <p className="muted">{cash ? "Your space is booked now and you pay at the counter." : "You pay on the next page. Test payments only, no real money moves."}</p>
        </fieldset>
      </div>

      <aside className="bkside">
        <section className="place" aria-label="The shop">
          <div className="photo">
            {/* eslint-disable-next-line @next/next/no-img-element -- already sized for the screen */}
            <img src={`/photos/${photo.file}.jpg`} data-grade={photo.grade} alt="" />
            {sky && <span className="wx" title={sky.estimate ? "Estimate" : "Measured at the nearest airport"}><Icon name="cloud" />{shop.city} {sky.degrees}°C · {photo.scene}</span>}
          </div>
          <div className="info">
            <h2>{shop.name}</h2>
            <p className="muted">{shop.address}, {shop.city} · open {hours(shop)}</p>
            <p>{shop.directions}</p>
            <div className="links">
              <a className="btn sm ghost" href={mapLink(shop)} target="_blank" rel="noopener noreferrer"><Icon name="map" />Open in maps</a>
              <button type="button" className="btn sm ghost" onClick={share}><Icon name="share" />{shared ? "Copied" : "Share"}</button>
            </div>
          </div>
        </section>
        <section className="summary" aria-live="polite" aria-label="Your booking">
          {alert && <p className="live" role="status">{alert}</p>}
          <h2>Your booking</h2>
          <dl>
            <div><dt>Shop</dt><dd>{shop.name}</dd></div>
            <div><dt>Bags</dt><dd>{picked || "—"}</dd></div>
            <div><dt>Time</dt><dd>{length ? `${length} h (${clock(drop)} – ${clock(pick)})` : "—"}</dd></div>
            {quote?.hours !== undefined && <div><dt>Hourly price</dt><dd>{ksh(perHour * quote.hours)}</dd></div>}
          </dl>
          <p className="total"><span>Total</span><b>{total !== undefined ? ksh(total) : "—"}</b></p>
          {!quote && <p className="muted">{ready ? "Checking price…" : "Choose times and bags to see the price."}</p>}
          {quote?.error === "full" && quote.left && <p className="muted">Full for those hours: {sizes.filter((z) => (chosen[z.id] ?? 0) > (quote.left![z.id] ?? 0)).map((z) => z.name.toLowerCase()).join(" and ")} shelves. Try other times or fewer bags.</p>}
          {(error || quote?.error) && <p className="error" role="alert">{messages[error || quote!.error!] ?? messages.bad_request}</p>}
          <button className="btn main wide" disabled={pending || !quote || quote.error !== null}>
            {pending ? "Holding your space…" : cash ? `Confirm booking${total !== undefined ? `, pay ${ksh(total)} at the shop` : ""}` : `Pay${total !== undefined ? ` ${ksh(total)}` : ""} with ${wayName}`}
          </button>
          <p className="fine">Free to cancel before drop-off · No account needed</p>
        </section>
      </aside>
    </form>
  );
}
