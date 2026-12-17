"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Qr from "../../../qr";
import { usePop } from "../../pop";
import CountUp from "../../count-up";
import Tick from "../../tick";
import { toast } from "../../toast";
import { cardPage, check, prompt } from "./pay";
import Step from "./step";

const ways = [["mpesa", "M-Pesa"], ["airtel", "Airtel Money"], ["card", "Card"], ["cash", "Cash"]] as const;
type Way = (typeof ways)[number][0];

/** Every way to take a payment at the counter. */
export default function PaySheet({ code, owed, phone, prompts }: { code: string; owed: number; phone: string; prompts: boolean }) {
  const { refresh } = usePop();
  const [way, setWay] = useState<Way>("mpesa");
  const [number, setNumber] = useState(phone);
  const [sent, setSent] = useState<{ ref: string; page?: string; until: number } | null>(null);
  const [left, setLeft] = useState(0);
  const [state, setState] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const name = ways.find(([key]) => key === way)![1];

  useEffect(() => {
    if (!sent) return;
    let stopped = false;
    const clock = setInterval(() => setLeft(Math.max(0, Math.ceil((sent.until - Date.now()) / 1000))), 1000);
    (async () => {
      while (!stopped && Date.now() < sent.until + 5000) {
        await new Promise((r) => setTimeout(r, 5000));
        if (stopped) return;
        const popped = !!box.current?.closest("dialog");
        const result = await check(code, sent.ref).catch(() => "pending");
        if (result === "paid" && !popped) toast(`KSh ${owed.toLocaleString("en-GB")} received (test)`); // the full page has already moved on
        if (stopped || result === "pending") continue;
        setState(result);
        if (result === "paid") setTimeout(refresh, 1600); // long enough to see the tick
        else setSent(null);
        return;
      }
      if (!stopped) { setState("late"); setSent(null); }
    })();
    return () => { stopped = true; clearInterval(clock); };
  }, [sent, code, refresh, owed]);

  function go() {
    setError("");
    setState("");
    start(async () => {
      const result = await (way === "card" ? cardPage(code) : prompt(code, way as "mpesa" | "airtel", number)).catch(() => ({ error: "No connection. Try again." }));
      if ("error" in result) return setError(result.error);
      const seconds = way === "card" ? 600 : 180;
      setLeft(seconds);
      setSent({ ...result, until: Date.now() + seconds * 1000 });
    });
  }
  function choose(next: Way) { setWay(next); setSent(null); setState(""); setError(""); }

  if (state === "paid") return (
    <div className="paid" role="status">
      <Tick />
      <strong>KSh <CountUp value={owed} /> received (test)</strong>
    </div>
  );

  return (
    <div className="pay" ref={box}>
      <fieldset className="ways" disabled={pending}>
        <legend>How is the customer paying?</legend>
        {ways.map(([key, label]) => (
          <label key={key}><input type="radio" name="way" checked={way === key} onChange={() => choose(key)} />{label}</label>
        ))}
      </fieldset>

      {way === "cash" ? (
        <Step code={code} step="pay" label={`I received KSh ${owed}`}><input type="hidden" name="amount" value={owed} /></Step>
      ) : sent ? (
        <div className="waiting" role="status" key="waiting">
          {sent.page ? (
            <>
              <Qr text={sent.page} label="Card payment page" />
              <p>Ask the customer to scan this and pay on their own phone.</p>
            </>
          ) : (
            <p><strong>Prompt sent to {number}.</strong> Ask the customer to enter their {name} PIN.</p>
          )}
          <p className="muted" aria-hidden="true"><span className="pulse" /> Waiting, <CountUp value={`${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`} /> left</p>
          <button type="button" className="secondary" onClick={() => setSent(null)}>Stop waiting</button>
        </div>
      ) : way === "card" ? (
        <button type="button" className="primary" disabled={pending} onClick={go} key="card">{pending ? "Opening…" : "Show card payment code"}</button>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); go(); }} key={way}>
          <label>Customer&apos;s {name} number<input type="tel" required value={number} maxLength={20} autoComplete="off" onChange={(e) => setNumber(e.target.value)} /></label>
          <button className="primary" disabled={pending || !prompts}>{pending ? "Sending…" : <span>Send prompt for KSh <CountUp value={owed} /></span>}</button>
          {!prompts && <p className="muted">Phone prompts need a Paystack test key first. Until then, choose Card: that page also takes M-Pesa.</p>}
        </form>
      )}
      {(state === "failed" || state === "late") && (
        <p className="error" role="alert">{state === "failed" ? "The payment did not go through. Try again or choose another way." : "No answer in time. If the customer did pay, it will still appear here."}</p>
      )}
      {state === "refund_due" && <p className="error" role="alert">The money arrived but could not be used for this booking. It is listed under Alerts as a refund.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
