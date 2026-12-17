"use client";

import { useActionState, useState } from "react";
import { usePop } from "../../pop";
import { counter } from "./actions";

export default function Step({ code, step, label, confirm, quiet, children }: {
  code: string; step: "pay" | "in" | "out"; label: string; confirm?: string; quiet?: boolean; children?: React.ReactNode;
}) {
  const { refresh } = usePop();
  const [sure, setSure] = useState(false);
  const [error, action, pending] = useActionState(async (previous: string, form: FormData) => {
    const problem = await counter(code, previous, form);
    if (!problem) refresh();
    return problem;
  }, "");
  // handing bags over cannot be undone, so it takes a second, different tap
  if (confirm && !sure) return <button type="button" className={quiet ? "secondary" : "primary"} onClick={() => setSure(true)}>{label}</button>;
  return (
    <form action={action}>
      <input type="hidden" name="step" value={step} />
      {confirm && <p className="notice">{confirm}</p>}
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : confirm ? "Yes, hand over" : label}</button>
      {confirm && <button type="button" className="secondary" onClick={() => setSure(false)}>Not yet</button>}
    </form>
  );
}
