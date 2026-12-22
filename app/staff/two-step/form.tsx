"use client";

import { useActionState } from "react";
import { confirmTwoStep } from "./actions";

export default function ConfirmForm() {
  const [error, action, pending] = useActionState(confirmTwoStep, "");
  return (
    <form action={action}>
      <label>
        The 6-digit code the app shows now
        <input name="code" inputMode="numeric" pattern="[0-9 ]{6,7}" maxLength={7} required autoComplete="one-time-code" />
      </label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={pending}>{pending ? "Checking…" : "Turn on two-step sign-in"}</button>
    </form>
  );
}
