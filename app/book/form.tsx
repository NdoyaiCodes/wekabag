"use client";

import { useEffect, useState, useTransition } from "react";
import { messages } from "@/lib/booking";
import { hoursText, ksh, type Opening } from "@/lib/stats";
import { createHold, getQuote, type Quote } from "./actions";

export type BagSize = { id: number; name: string; hourly_price: number; location_id: number };
export type Shop = Opening & { id: number; name: string; city: string; address: string; day_hours: number };

const weekdays = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export default function BookingForm({ sizes: all, shops, first }: { sizes: BagSize[]; shops: Shop[]; first: number }) {
  const [at, setAt] = useState(first);
  const [drop, setDrop] = useState("");
  const [pick, setPick] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({}); // by size name, so changing shop keeps them
  const [details, setDetails] = useState({ name: "", phone: "", email: "", terms: false, consent: false });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const shop = shops.find((s) => s.id === at)!;
  const sizes = all.filter((s) => s.location_id === at);
  const chosen = Object.fromEntries(sizes.map((s) => [s.id, counts[s.name] ?? 0]));
  const count = Object.values(chosen).reduce((a, b) => a + b, 0);
  const ready = drop !== "" && pick !== "" && count > 0;

  useEffect(() => {
    setQuote(null);
    if (!ready) return;
    let stale = false;
    const wait = setTimeout(() => {
      getQuote({ shop: at, drop, pick, bags: chosen })
        .then((q) => !stale && setQuote(q))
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
      const result = await createHold({ shop: at, drop, pick, bags: chosen, ...details });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit}>
      <div>
      <fieldset className="card where">
        <legend>Where</legend>
        <div className="filters" role="group" aria-label="City">
          {[...new Set(shops.map((s) => s.city))].map((city) => (
            <button key={city} type="button" aria-pressed={city === shop.city} onClick={() => city !== shop.city && setAt(shops.find((s) => s.city === city)!.id)}>{city}</button>
          ))}
        </div>
        <div className="ways">
          {shops.filter((s) => s.city === shop.city).map((s) => (
            <label key={s.id}>
              <input type="radio" name="shop" checked={s.id === at} onChange={() => setAt(s.id)} />
              <span>{s.name}</span><span className="muted">{s.address}</span>
            </label>
          ))}
        </div>
        <p className="muted">Open {hoursText(shop)}{shop.closed_weekdays.length > 0 && `, closed ${shop.closed_weekdays.map((d) => weekdays[d - 1]).join(" and ")}`}</p>
      </fieldset>
      <div className="card">
      <h2>When</h2>
      <div className="two sides">
      <label>
        Drop-off
        <input type="datetime-local" required value={drop} onChange={(e) => setDrop(e.target.value)} />
      </label>
      <label>
        Pick-up
        <input type="datetime-local" required value={pick} min={drop} onChange={(e) => setPick(e.target.value)} />
      </label>

      </div>
      </div>
      <div className="card">
      <h2>Your bags</h2>
      <ul>
        {sizes.map((size) => (
          <li key={size.id}>
            <span>
              <strong>{size.name}</strong>
              <span className="muted">{ksh(size.hourly_price)} an hour, at most {ksh(size.hourly_price * shop.day_hours)} a day</span>
            </span>
            <span className="stepper">
              <button type="button" onClick={() => change(size.name, -1)} aria-label={`Remove a ${size.name} bag`}>−</button>
              <output aria-label={`${size.name} bags`}>{chosen[size.id]}</output>
              <button type="button" onClick={() => change(size.name, 1)} aria-label={`Add a ${size.name} bag`}>+</button>
            </span>
          </li>
        ))}
      </ul>
      </div>
      </div>

      <div>
      <div className="card">
      <h2>Your details</h2>
      <label>
        Name
        <input required maxLength={100} autoComplete="name" value={details.name} onChange={text("name")} />
      </label>
      <label>
        Phone
        <input required type="tel" autoComplete="tel" placeholder="0712 345 678" value={details.phone} onChange={text("phone")} />
      </label>
      <label>
        Email (optional)
        <input type="email" autoComplete="email" value={details.email} onChange={text("email")} />
      </label>
      <label className="check">
        <input type="checkbox" required checked={details.terms} onChange={tick("terms")} />
        I am not storing cash, valuables, food that spoils, or anything dangerous or illegal.
      </label>
      <label className="check">
        <input type="checkbox" checked={details.consent} onChange={tick("consent")} />
        Send me messages about this booking.
      </label>
      </div>

      <div className="pricebar" aria-live="polite">
        {quote?.total !== undefined ? (
          <p>
            <span className="price">{ksh(quote.total)}</span> for {count} {count === 1 ? "bag" : "bags"}, {quote.hours}{" "}
            {quote.hours === 1 ? "hour" : "hours"}
            <span className="muted">{quote.charged! < quote.hours! ? `You only pay for ${quote.charged}: the daily maximum applies` : `${quote.left} spaces left for that time`}</span>
          </p>
        ) : (
          <p className="muted">{ready ? "Checking price…" : "Choose times and bags to see the price."}</p>
        )}
        {(error || quote?.error) && <p className="error">{messages[error || quote!.error!] ?? messages.bad_request}</p>}
        <button className="primary" disabled={pending || !quote || quote.error !== null}>
          {pending ? "Holding your space…" : "Continue to payment"}
        </button>
      </div>
      </div>
    </form>
  );
}
