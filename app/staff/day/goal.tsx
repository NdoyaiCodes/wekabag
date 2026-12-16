"use client";

import { useActionState } from "react";
import { setGoal } from "./actions";

export default function Goal({ goal }: { goal: number | null }) {
  const [message, action, pending] = useActionState(setGoal, "");
  return (
    <form action={action} className="inline">
      <label>Daily takings goal, KSh<input name="goal" type="number" inputMode="numeric" min={1} max={10000000} required defaultValue={goal ?? ""} /></label>
      <button className="primary" disabled={pending}>{pending ? "Saving…" : "Save goal"}</button>
      <p className="muted" role="status">{message}</p>
    </form>
  );
}
