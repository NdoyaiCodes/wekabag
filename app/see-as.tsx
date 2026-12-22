"use client";

import { useTransition } from "react";
import { seeAs } from "./see-as-action";

/** Client, Staff or Admin: the same pages each person sees. */
export default function SeeAs({ current, admin, className = "" }: { current: "client" | "staff" | "admin"; admin: boolean; className?: string }) {
  const [pending, start] = useTransition();
  const views = admin ? (["client", "staff", "admin"] as const) : (["client", "staff"] as const);
  return (
    <div className={`seeas ${className}`} role="group" aria-label="View as" aria-busy={pending}>
      <span>View as</span>
      {views.map((v) => (
        <button key={v} type="button" aria-pressed={v === current} disabled={pending} onClick={() => v !== current && start(() => seeAs(v))}>{v}</button>
      ))}
    </div>
  );
}
