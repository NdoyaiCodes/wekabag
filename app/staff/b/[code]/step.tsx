"use client";

import { useActionState, useRef, useState } from "react";
import { usePop } from "../../pop";
import Tick from "../../tick";
import { toast } from "../../toast";
import { counter } from "./actions";

const said = {
  pay: "Payment received", in: "Bags checked in", out: "Bags handed over",
  cancel: "Booking cancelled", away: "Space freed", back: "Booking is open again", refund: "Marked as refunded",
  missing: "Marked missing. The owner can see it", found: "Bag is back on the shelf",
};

export default function Step({ code, step, label, confirm, yes, quiet, children }: {
  code: string; step: keyof typeof said; label: string; confirm?: string; yes?: string; quiet?: boolean; children?: React.ReactNode;
}) {
  const { refresh } = usePop();
  const [sure, setSure] = useState(false);
  const [done, setDone] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const [error, action, pending] = useActionState(async (previous: string, form: FormData) => {
    const popped = !!box.current?.closest("dialog"); // a full page moves on by itself, so there the message says it
    const problem = await counter(code, previous, form);
    if (problem) return problem;
    if (popped) { setDone(true); setTimeout(refresh, 1600); } // long enough to see the tick
    else toast(said[step]);
    return "";
  }, "");
  if (done) return <div className="paid" role="status"><Tick /><strong>{said[step]}</strong></div>;
  // what cannot be undone takes a second, different tap
  if (confirm && !sure) return <button type="button" className={quiet ? "secondary" : "primary"} onClick={() => setSure(true)}>{label}</button>;
  return (
    <form action={action} ref={box}>
      <input type="hidden" name="step" value={step} />
      {confirm && <p className="notice">{confirm}</p>}
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : confirm ? yes : label}</button>
      {confirm && <button type="button" className="secondary" onClick={() => setSure(false)}>Not yet</button>}
    </form>
  );
}
