"use client";

import { useState, useTransition } from "react";
import { toast } from "../../staff/toast";
import { cancel } from "./actions";

/** Cancelling cannot be undone, so it takes two taps. */
export default function Cancel({ token, paid }: { token: string; paid: string }) {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (!sure) return <button type="button" className="secondary" onClick={() => setSure(true)}>Cancel booking</button>;
  return (
    <div className="actions">
      <p className="hold" role="status">Cancel this booking? This cannot be undone.{paid && ` Your ${paid} will be sent back.`}</p>
      <button type="button" className="secondary" disabled={pending} onClick={() => start(async () => {
        const result = await cancel(token).catch(() => ({ error: "No connection. Try again." }));
        if (result.error) setError(result.error);
        else toast("Booking cancelled.");
      })}>{pending ? "Cancelling…" : "Yes, cancel it"}</button>
      <button type="button" className="primary" disabled={pending} onClick={() => setSure(false)}>Keep my booking</button>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
