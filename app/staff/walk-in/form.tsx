"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { messages } from "@/lib/booking";
import type { Quote } from "../../book/actions";
import CountUp from "../count-up";
import { usePop } from "../pop";
import { price, walkIn } from "./actions";

type Size = { id: number; name: string; space: number; hourly_price: number };
// what a datetime field in Nairobi would show, whatever this computer's own time zone is
const nairobi = (at: number) => new Date(at + 3 * 36e5).toISOString().slice(0, 16);

export default function WalkInForm({ sizes, free, closes }: { sizes: Size[]; free: number; closes: string }) {
  const [{ error, code }, action, pending] = useActionState(walkIn, {});
  const [pick, setPick] = useState("");
  const [bags, setBags] = useState<Record<string, number>>({});
  const [typed, setTyped] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [asking, setAsking] = useState(false); // the old price stays, faded, until the new one rolls in
  const router = useRouter();
  const pop = usePop();
  useEffect(() => {
    if (code && !pop.open(`/staff/b/${code}`, null)) router.push(`/staff/b/${code}`);
  }, [code]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new booking

  const count = Object.values(bags).reduce((a, b) => a + b, 0);
  const left = free - sizes.reduce((n, s) => n + (bags[s.id] ?? 0) * s.space, 0);
  const ready = pick !== "" && count > 0;
  useEffect(() => {
    setAsking(ready);
    if (!ready) return setQuote(null);
    let stale = false;
    const wait = setTimeout(() => {
      price(pick, bags).catch((): Quote => ({ error: "bad_request" })).then((q) => { if (!stale) { setQuote(q); setAsking(false); } });
    }, 250);
    return () => { stale = true; clearTimeout(wait); };
  }, [pick, bags, ready]);

  const change = (id: number, by: number) => setBags((old) => ({ ...old, [id]: Math.max(0, (old[id] ?? 0) + by) }));
  const problem = error ?? (quote?.error && (messages[quote.error] ?? messages.bad_request));

  return (
    <form action={action} onInput={() => setTyped(true)} data-unsaved={(typed || count > 0 || pick) && !code ? "" : undefined}>
      <label>Customer name<input name="name" required maxLength={100} autoComplete="off" autoFocus /></label>
      <label>Phone<input name="phone" type="tel" required placeholder="0712 345 678" autoComplete="off" /></label>
      <div className="full stay">
        <label>Pick-up<input name="pick" type="datetime-local" required value={pick} onChange={(e) => setPick(e.target.value)} /></label>
        <div className="presets" role="group" aria-label="Quick pick-up times">
          <button type="button" className="act" onClick={() => setPick(nairobi(Date.now() + 2 * 36e5))}><CountUp value="+2 hours" /></button>
          <button type="button" className="act" onClick={() => setPick(nairobi(Date.now() + 4 * 36e5))}><CountUp value="+4 hours" /></button>
          <button type="button" className="act" onClick={() => setPick(`${nairobi(Date.now()).slice(0, 11)}${closes}`)}><CountUp value={`Closing, ${closes}`} /></button>
        </div>
      </div>
      <ul className="full sizes">
        {sizes.map((size) => (
          <li key={size.id}>
            <span><strong>{size.name}</strong><span className="muted">KSh <CountUp value={size.hourly_price} /> an hour</span>
              <span className="muted">Room for <CountUp value={Math.max(0, Math.floor(left / size.space))} /> more</span></span>
            <span className="stepper">
              <button type="button" onClick={() => change(size.id, -1)} disabled={!bags[size.id]} aria-label={`Remove a ${size.name} bag`}>−</button>
              <output aria-label={`${size.name} bags`}><CountUp value={bags[size.id] ?? 0} /></output>
              <button type="button" onClick={() => change(size.id, 1)} disabled={left < size.space || count >= 10} aria-label={`Add a ${size.name} bag`}>+</button>
            </span>
            <input type="hidden" name={`bag-${size.id}`} value={bags[size.id] ?? 0} />
          </li>
        ))}
      </ul>
      <label className="check full">
        <input name="consent" type="checkbox" />
        The customer agrees to get messages about this booking.
      </label>
      <div className="full sum" aria-live="polite">
        {problem ? <p className="error">{problem}</p>
          : quote?.total !== undefined ? <p aria-busy={asking}><span className="muted">{asking ? "Working out the price…" : <CountUp value={`${count} ${count === 1 ? "bag" : "bags"}, ${quote.hours} ${quote.hours === 1 ? "hour" : "hours"}`} />}</span><strong className="num">KSh <CountUp value={quote.total} /></strong></p>
          : <p className="muted">{ready ? "Working out the price…" : "Choose a pick-up time and bags to see the price."}</p>}
        <button className="primary" disabled={pending || !count}>{pending ? "Saving…" : "Continue to payment"}</button>
      </div>
    </form>
  );
}
