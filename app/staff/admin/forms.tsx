"use client";

import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { retry } from "../messages/actions";
import { findCustomer, forget, type Found } from "./actions";

export function RetryButton({ id }: { id: number }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState("");
  return (
    <span className="retry">
      <button type="button" className="secondary" disabled={pending} onClick={() => start(async () => setSaid((await retry(id)).error ?? "Sent"))}>
        {pending ? "Sending…" : "Try again"}
      </button>
      {said && <span role="status" className="muted"> {said}</span>}
    </span>
  );
}

export function CustomerTool() {
  const [found, look, looking] = useActionState(findCustomer, {});
  const [gone, remove, removing] = useActionState(forget, {});
  const shown = gone.done ? {} : found;
  return (
    <div className="form">
      <form action={look} className="form">
        <label>Customer phone number<input name="phone" inputMode="tel" autoComplete="off" required maxLength={20} placeholder="0712 345 678" /></label>
        <button className="secondary" disabled={looking}>{looking ? "Looking…" : "Find customer"}</button>
      </form>
      {found.error && <p role="alert" className="bad">{found.error}</p>}
      {gone.done && <p role="status">{gone.done}</p>}
      {shown.phone && (
        <>
          <p className="muted">{shown.bookings?.length ?? 0} booking{shown.bookings?.length === 1 ? "" : "s"}{shown.account ? " · has an account" : " · no account"}</p>
          <ul className="admin-list">
            {shown.bookings?.map((b) => (
              <li key={b.code}><Link href={`/staff/b/${b.code}`}>{b.customer_name} · {b.code}</Link> <span className="muted">{b.locations?.name} · {b.status} · {b.drop_at.slice(0, 10)}</span></li>
            ))}
          </ul>
          <form action={remove} className="form">
            <input type="hidden" name="phone" value={shown.phone} />
            <label className="check"><input type="checkbox" name="sure" value="yes" required /> Delete this customer&apos;s name, phone, email, messages and account. This can&apos;t be undone. Their bookings stay, without their details, for the accounts.</label>
            <button className="btn bad" disabled={removing}>{removing ? "Deleting…" : "Delete their details"}</button>
          </form>
          {gone.error && <p role="alert" className="bad">{gone.error}</p>}
        </>
      )}
    </div>
  );
}
