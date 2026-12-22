"use client";

import { useEffect, useState, useTransition } from "react";
import { messages } from "@/lib/booking";
import { ksh, type Opening } from "@/lib/stats";
import { createHold, getQuote, type Quote } from "./actions";

export type BagSize = { id: number; name: string; hourly_price: number; space: number; location_id: number };
export type Shop = Opening & {
  id: number; name: string; city: string; address: string; landmark: string; directions: string;
  lat: number; lng: number; total_space: number; day_hours: number; free: number;
};

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const fits: Record<string, string> = { Small: "Daypacks, laptop bags, shopping", Medium: "Backpacks, carry-on trolleys", Large: "Suitcases, hiking packs" };
const ways = [["mpesa", "M-Pesa"], ["airtel", "Airtel Money"], ["card", "Card"], ["cash", "Cash at shop"]] as const;
const hours = (shop: Opening) => `${shop.opens_at.slice(0, 5)} – ${shop.closes_at.slice(0, 5)}`;
const clock = (local: string) => local.slice(11, 16);

export default function BookingForm({ sizes: all, shops, first }: { sizes: BagSize[]; shops: Shop[]; first: number }) {
  const [at, setAt] = useState(first);
  const [look, setLook] = useState("");
  const [drop, setDrop] = useState("");
  const [pick, setPick] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({}); // by size name, so changing shop keeps them
  const [details, setDetails] = useState({ name: "", phone: "", email: "", terms: false, consent: true });
  const [way, setWay] = useState<(typeof ways)[number][0]>("mpesa");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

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

  const change = (name: string, by: number) =>
    setCounts((old) => ({ ...old, [name]: Math.min(10, Math.max(0, (old[name] ?? 0) + by)) }));
  const text = (key: "name" | "phone" | "email") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.value });
  const tick = (key: "terms" | "consent") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.checked });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const result = await createHold({ shop: at, drop, pick, bags: chosen, ...details, pay: cash ? "location" : "online" });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form className="bk" onSubmit={submit}>
      <div className="bkmain">
        <div className="cities" role="group" aria-label="City">
          {[...new Set(shops.map((s) => s.city))].map((city) => (
            <button key={city} type="button" aria-pressed={city === shop.city} onClick={() => { if (city !== shop.city) { setAt(shops.find((s) => s.city === city)!.id); setLook(""); } }}>{city}</button>
          ))}
        </div>

        <fieldset>
          <legend><i>01</i> / Select location</legend>
          <input type="search" placeholder="Search shop, street or landmark" aria-label="Search shops" value={look} onChange={(e) => setLook(e.target.value)} />
          <div className="shops" role="radiogroup" aria-label="Shop">
            {here.map((s) => (
              <label key={s.id} className={s.id === at ? "shop on" : "shop"}>
                <input type="radio" name="shop" checked={s.id === at} onChange={() => setAt(s.id)} />
                <span className="name">{s.name} — {s.address}</span>
                {s.id === at ? (
                  <>
                    <span className="tag">Selected</span>
                    <span className="info">Near {s.landmark} · {hours(s)}{s.closed_weekdays.length > 0 && ` · closed ${s.closed_weekdays.map((d) => weekdays[d - 1]).join(" and ")}`}</span>
                    <span className="gold">{s.free} spaces free now · from {ksh(Math.min(...all.filter((z) => z.location_id === s.id).map((z) => z.hourly_price)))}/hr · daily max {s.day_hours} hours</span>
                  </>
                ) : <span className="info">Near {s.landmark} · {s.free} spaces free</span>}
              </label>
            ))}
            {here.length === 0 && <p className="muted">No shop matches that here.</p>}
          </div>
        </fieldset>

        <fieldset>
          <legend><i>02</i> / Date &amp; time</legend>
          <div className="cells">
            <label>Drop-off<input type="datetime-local" required value={drop} onChange={(e) => setDrop(e.target.value)} /></label>
            <label>Pick-up<input type="datetime-local" required value={pick} min={drop} onChange={(e) => setPick(e.target.value)} /></label>
            <p><span>Duration</span><b>{length ? `${length} ${length === 1 ? "hour" : "hours"}` : "—"}</b></p>
          </div>
        </fieldset>

        <fieldset>
          <legend><i>03</i> / Bag selection</legend>
          <div className="sizes">
            {sizes.map((size) => (
              <div key={size.id} className={chosen[size.id] ? "size on" : "size"}>
                <b>{size.name}</b>
                <span className="fits">{fits[size.name] ?? ""}</span>
                <span className="rate">{ksh(size.hourly_price)} / hr</span>
                <span className="stepper">
                  <button type="button" onClick={() => change(size.name, -1)} aria-label={`Remove a ${size.name} bag`}>−</button>
                  <output aria-label={`${size.name} bags`}>{chosen[size.id]}</output>
                  <button type="button" onClick={() => change(size.name, 1)} aria-label={`Add a ${size.name} bag`}>+</button>
                </span>
              </div>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend><i>04</i> / Contact</legend>
          <div className="cells two">
            <label>Name<input required maxLength={100} autoComplete="name" value={details.name} onChange={text("name")} /></label>
            <label>Phone<input required type="tel" autoComplete="tel" placeholder="0712 345 678" value={details.phone} onChange={text("phone")} /></label>
            <label>Email (optional)<input type="email" autoComplete="email" value={details.email} onChange={text("email")} /></label>
          </div>
          <label className="check"><input type="checkbox" checked={details.consent} onChange={tick("consent")} /> Send my ticket and updates on WhatsApp</label>
          <label className="check"><input type="checkbox" required checked={details.terms} onChange={tick("terms")} /> I am not storing cash, valuables, food that spoils, or anything dangerous or illegal.</label>
        </fieldset>

        <fieldset>
          <legend><i>05</i> / Payment</legend>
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
          <h2>{shop.name}</h2>
          <p>{shop.address}, {shop.city}</p>
          <p className="mono">Near {shop.landmark} · open {hours(shop)}</p>
          <p>{shop.directions}</p>
          <a href={`https://www.google.com/maps/search/?api=1&query=${shop.lat},${shop.lng}`} target="_blank" rel="noopener noreferrer">Open in maps ↗</a>
        </section>
        <section className="summary" aria-live="polite" aria-label="Booking summary">
          <h2>Booking summary</h2>
          <dl>
            <div><dt>Location</dt><dd>{shop.name}</dd></div>
            <div><dt>Bags</dt><dd>{picked || "—"}</dd></div>
            <div><dt>Duration</dt><dd>{length ? `${length} h (${clock(drop)} – ${clock(pick)})` : "—"}</dd></div>
            {quote?.hours !== undefined && <div><dt>Base</dt><dd>{ksh(perHour * quote.hours)}</dd></div>}
            {quote?.charged !== undefined && quote.charged < quote.hours! && <div><dt>Daily max</dt><dd>−{ksh(perHour * (quote.hours! - quote.charged))}</dd></div>}
          </dl>
          <p className="total"><span>Total</span><b>{total !== undefined ? ksh(total) : "—"}</b></p>
          {!quote && <p className="muted">{ready ? "Checking price…" : "Choose times and bags to see the price."}</p>}
          {quote?.left !== undefined && !quote.error && <p className="muted">{quote.left} spaces left for that time</p>}
          {(error || quote?.error) && <p className="error" role="alert">{messages[error || quote!.error!] ?? messages.bad_request}</p>}
          <button className="btn gold wide" disabled={pending || !quote || quote.error !== null}>
            {pending ? "Holding your space…" : `${cash ? "Confirm booking" : "Continue to payment"}${total !== undefined ? ` — ${ksh(total)}` : ""}`}
          </button>
          <ul className="small">
            <li>Cancel free any time before drop-off</li>
            <li>Bags tagged and kept in a staffed shop</li>
            <li>No account needed · ticket by WhatsApp</li>
          </ul>
        </section>
      </aside>
    </form>
  );
}
