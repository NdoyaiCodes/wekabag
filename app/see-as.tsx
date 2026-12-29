"use client";

import { useTransition } from "react";
import { seeAs } from "./see-as-action";

/** Client, Staff or Admin: the same pages each person sees. */
export default function SeeAs({ current, admin, className = "" }: { current: "book" | "staff" | "admin"; admin: boolean; className?: string }) {
  const [pending, start] = useTransition();
  const views = admin ? (["book", "staff", "admin"] as const) : (["book", "staff"] as const);
  return (
    <div className={`seeas ${className}`} role="group" aria-label="Choose a page" aria-busy={pending}>
      {views.map((v) => (
        <button key={v} type="button" aria-pressed={v === current} disabled={pending} onClick={() => v !== current && start(() => seeAs(v))}>{v === "book" ? "Book" : v}</button>
      ))}
    </div>
  );
}
