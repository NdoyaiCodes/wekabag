"use client";

import { useActionState } from "react";
import { usePop } from "../../pop";
import { counter } from "./actions";

export default function Step({ code, step, label, children }: {
  code: string; step: "pay" | "in" | "out"; label: string; children?: React.ReactNode;
}) {
  const { refresh } = usePop();
  const [error, action, pending] = useActionState(async (previous: string, form: FormData) => {
    const problem = await counter(code, previous, form);
    if (!problem) refresh();
    return problem;
  }, "");
  return (
    <form action={action}>
      <input type="hidden" name="step" value={step} />
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Saving…" : label}</button>
    </form>
  );
}
