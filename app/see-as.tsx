"use client";

import { useTransition } from "react";
import { seeAs } from "./see-as-action";

/** Client, Staff or Admin: the same pages each person sees. */
export default function SeeAs({ current, admin, className = "" }: { current: "client" | "staff" | "admin"; admin: boolean; className?: string }) {
  const [pending, start] = useTransition();
  return (
    <label className={`seeas ${className}`}>
      <select aria-label="View as" value={current} disabled={pending} onChange={(e) => { const v = e.target.value; start(() => seeAs(v)); }}>
        <option value="client">Client</option>
        <option value="staff">Staff</option>
        {admin && <option value="admin">Admin</option>}
      </select>
    </label>
  );
}
