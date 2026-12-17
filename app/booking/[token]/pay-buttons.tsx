"use client";

import { useState, useTransition } from "react";
import { messages } from "@/lib/booking";
import { pay } from "./actions";

export default function PayButtons({ token, label, shop }: { token: string; label: string; shop?: boolean }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const go = (how: "online" | "location") => () => {
    setError("");
    start(async () => {
      const result = await pay(token, how);
      if (result?.error) setError(result.error);
    });
  };

  return (
    <div className="actions">
      <button className="primary" disabled={pending} onClick={go("online")}>{label}</button>
      {shop && <button className="secondary" disabled={pending} onClick={go("location")}>Pay at the shop</button>}
      <p className="muted" aria-live="polite">{pending ? "One moment…" : "Test payments only. No real money moves."}</p>
      {error && <p className="error" role="alert">{messages[error] ?? messages.bad_request}</p>}
    </div>
  );
}
