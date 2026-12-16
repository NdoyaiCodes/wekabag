"use client";

import { useEffect, useState, useTransition } from "react";
import { messages } from "@/lib/booking";
import { createHold, getQuote, type Quote } from "./actions";

export type BagSize = { id: number; name: string; hourly_price: number };

export default function BookingForm({ sizes }: { sizes: BagSize[] }) {
  const [drop, setDrop] = useState("");
  const [pick, setPick] = useState("");
  const [bags, setBags] = useState<Record<string, number>>({});
  const [details, setDetails] = useState({ name: "", phone: "", email: "", terms: false, consent: false });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  const count = Object.values(bags).reduce((a, b) => a + b, 0);
  const ready = drop !== "" && pick !== "" && count > 0;

  useEffect(() => {
    setQuote(null);
    if (!ready) return;
    let stale = false;
    const wait = setTimeout(() => {
      getQuote({ drop, pick, bags })
        .then((q) => !stale && setQuote(q))
        .catch(() => !stale && setQuote({ error: "bad_request" }));
    }, 400);
    return () => {
      stale = true;
      clearTimeout(wait);
    };
  }, [drop, pick, bags, ready]);

  const change = (id: number, by: number) =>
    setBags((old) => ({ ...old, [id]: Math.min(10, Math.max(0, (old[id] ?? 0) + by)) }));
  const text = (key: "name" | "phone" | "email") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.value });
  const tick = (key: "terms" | "consent") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setDetails({ ...details, [key]: e.target.checked });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    start(async () => {
      const result = await createHold({ drop, pick, bags, ...details });
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={submit}>
      <label>
        Drop-off
        <input type="datetime-local" required value={drop} onChange={(e) => setDrop(e.target.value)} />
      </label>
      <label>
        Pick-up
        <input type="datetime-local" required value={pick} min={drop} onChange={(e) => setPick(e.target.value)} />
      </label>

      <h2>Your bags</h2>
      <ul>
        {sizes.map((size) => (
          <li key={size.id}>
            <span>
              <strong>{size.name}</strong>
              <span className="muted">KSh {size.hourly_price} an hour</span>
            </span>
            <span className="stepper">
              <button type="button" onClick={() => change(size.id, -1)} aria-label={`Remove a ${size.name} bag`}>−</button>
              <output aria-label={`${size.name} bags`}>{bags[size.id] ?? 0}</output>
              <button type="button" onClick={() => change(size.id, 1)} aria-label={`Add a ${size.name} bag`}>+</button>
            </span>
          </li>
        ))}
      </ul>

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

      <div className="pricebar" aria-live="polite">
        {quote?.total !== undefined ? (
          <p>
            <span className="price">KSh {quote.total}</span> for {count} {count === 1 ? "bag" : "bags"}, {quote.hours}{" "}
            {quote.hours === 1 ? "hour" : "hours"}
            <span className="muted">{quote.left} spaces left for that time</span>
          </p>
        ) : (
          <p className="muted">{ready ? "Checking price…" : "Choose times and bags to see the price."}</p>
        )}
        {(error || quote?.error) && <p className="error">{messages[error || quote!.error!] ?? messages.bad_request}</p>}
        <button className="primary" disabled={pending || !quote || quote.error !== null}>
          {pending ? "Holding your space…" : "Continue to payment"}
        </button>
      </div>
    </form>
  );
}
