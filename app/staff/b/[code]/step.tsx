"use client";

import { useActionState } from "react";
import { counter } from "./actions";

export default function Step({ code, step, label, children }: {
  code: string; step: "pay" | "in" | "out"; label: string; children?: React.ReactNode;
}) {
  const [error, action, pending] = useActionState(counter.bind(null, code), "");
  return (
    <form action={action}>
      <input type="hidden" name="step" value={step} />
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : label}</button>
    </form>
  );
}
