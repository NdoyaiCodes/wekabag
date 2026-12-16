"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { time } from "@/lib/stats";

export type Event = { id: number; action: string; created_at: string; bookings: { code: string; customer_name: string } };

const words: Record<string, string> = {
  checked_in: "checked in",
  checked_out: "collected their bags",
  counter_payment: "paid at the counter",
  pay_at_location: "booked, paying at the shop",
  payment_paid: "paid online",
  payment_prompt: "was sent a payment prompt",
  payment_refund_due: "is owed a refund",
  payment_reversed: "had a payment reversed",
};

export default function Feed({ events, now }: { events: Event[]; now: number }) {
  const list = useRef<HTMLUListElement>(null);
  const newest = useRef<number | null>(null);

  // a new entry slides in at the top and pushes the older ones down
  useLayoutEffect(() => {
    const ul = list.current;
    const last = newest.current;
    newest.current = events[0]?.id ?? 0;
    if (!ul || last === null) return;
    const added = events.findIndex((e) => e.id === last);
    if (added < 1) return;
    const rows = [...ul.children] as HTMLElement[];
    const push = rows[added].offsetTop - rows[0].offsetTop;
    if (ul.scrollTop > 0) { ul.scrollTop += push; return; } // someone is reading older entries: keep their place
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    rows.forEach((row, i) => row.animate(
      [{ transform: `translateY(${-push}px)`, opacity: i < added ? 0 : 1 }, { transform: "none", opacity: 1 }],
      { duration: 620, easing: "cubic-bezier(0.32, 0.72, 0, 1)" },
    ));
  }, [events]);

  if (events.length === 0) return <p className="muted">Nothing has happened yet.</p>;
  return (
    <ul className="feed" ref={list}>
      {events.map((e) => (
        <li key={e.id} className={now - Date.parse(e.created_at) < 120_000 ? "rowlink fresh" : "rowlink"}>
          <span><strong><Link href={`/staff/b/${e.bookings.code}`}>{e.bookings.customer_name}</Link></strong> {words[e.action] ?? e.action.replaceAll("_", " ")}</span>
          <span className="muted">{time(e.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}
