"use client";

import { useActionState } from "react";
import { toast } from "../toast";
import { setGoal } from "./actions";

export default function Goal({ goal }: { goal: number | null }) {
  const [message, action, pending] = useActionState(async (previous: string, form: FormData) => {
    const result = await setGoal(previous, form);
    if (result !== "Saved.") return result;
    toast("Daily goal saved.");
    return "";
  }, "");
  return (
    <form action={action} className="inline">
      <label>Daily takings goal, KSh<input name="goal" type="number" inputMode="numeric" min={1} max={10000000} required defaultValue={goal ?? ""} /></label>
      <button className="primary" disabled={pending}>{pending ? "Saving…" : "Save goal"}</button>
      <p className="muted" role="status">{message}</p>
    </form>
  );
}
