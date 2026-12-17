"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import Icon from "../icons";

export type Action = { href: string; label: string; icon: "chat" | "bag" | "ticket" };
const WIDE = 84; // each button, at rest
let closeLast = () => {}; // one row open at a time

/** A list row that slides left under the finger to show quick actions. Opening the row itself offers the same ones. */
export default function Swipe({ actions, className = "", children, ...rest }: { actions?: Action[]; className?: string; children: React.ReactNode } & { "data-key"?: string | number; inert?: boolean }) {
  const li = useRef<HTMLLIElement>(null);
  const hand = useRef<{ id: number; x: number; y: number; from: number; last: number; at: number; speed: number; on: boolean } | null>(null);
  const [open, setOpen] = useState(false);
  if (!actions?.length) return <li className={className} {...rest}>{children}</li>;
  const full = actions.length * WIDE;

  function settle(to: boolean) {
    const row = li.current;
    if (!row) return;
    row.classList.remove("held");
    row.style.setProperty("--x", to ? `${-full}px` : "0px");
    if (to) { closeLast(); closeLast = () => settle(false); }
    else closeLast = () => {};
    setOpen(to);
  }
  // the click that ends a drag, or that only closes the row, must not open the booking
  function swallow() {
    const stop = (e: Event) => { e.preventDefault(); e.stopPropagation(); };
    addEventListener("click", stop, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", stop, { capture: true }), 50);
  }
  function down(e: React.PointerEvent) {
    if (e.button !== 0 || (e.target as Element).closest(".acts")) return;
    const from = parseFloat(getComputedStyle(li.current!).getPropertyValue("--x")) || 0; // where it is now, even half way
    hand.current = { id: e.pointerId, x: e.clientX, y: e.clientY, from, last: e.clientX, at: e.timeStamp, speed: 0, on: false };
  }
  function move(e: React.PointerEvent) {
    const h = hand.current;
    if (!h || h.id !== e.pointerId) return;
    const dx = e.clientX - h.x;
    if (!h.on) {
      if (Math.hypot(dx, e.clientY - h.y) < 8) return;
      if (Math.abs(dx) < Math.abs(e.clientY - h.y)) { hand.current = null; return; } // scrolling the list
      h.on = true;
      li.current!.setPointerCapture(e.pointerId);
      li.current!.classList.add("held", "slid");
    }
    h.speed = (e.clientX - h.last) / Math.max(e.timeStamp - h.at, 1);
    h.last = e.clientX;
    h.at = e.timeStamp;
    const x = h.from + dx;
    li.current!.style.setProperty("--x", `${x > 0 ? x * 0.12 : x < -full ? -full + (x + full) * 0.35 : x}px`); // soft at both ends
  }
  function up(e: React.PointerEvent) {
    const h = hand.current;
    hand.current = null;
    if (!h) return;
    if (!h.on) { if (open) { swallow(); settle(false); } return; }
    swallow();
    // a flick carries on to where it was heading
    settle(e.type === "pointerup" && h.from + e.clientX - h.x + h.speed * 120 < -full / 2);
  }
  return (
    <li ref={li} className={`${className} swipe`} {...rest} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onDragStart={(e) => e.preventDefault()}
      onTransitionEnd={(e) => e.propertyName === "--x" && !open && !hand.current && li.current!.classList.remove("slid")}>
      {children}
      <span className="acts" inert={!open}>
        {actions.map((a, i) => <Link key={a.label} href={a.href} className={i === actions.length - 1 ? "main" : undefined} onClick={() => settle(false)}><Icon name={a.icon} />{a.label}</Link>)}
      </span>
    </li>
  );
}
