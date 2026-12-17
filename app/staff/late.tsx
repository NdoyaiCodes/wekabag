"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { calm, glide } from "@/lib/motion";
import Icon from "../icons";
import CountUp from "./count-up";
import { useStack } from "./toast";

export type Late = { id: string; code: string; name: string; text: string; href: string; consent: boolean };

/** Late pick-ups as a small stack under the bell. Pointing at it drops them down over a darkened page. A closed one waits in Alerts. */
export default function LateStack({ rows, closed }: { rows: Late[]; closed: string[] }) {
  const [hushed, setHushed] = useState(closed);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const left = rows.filter((r) => !hushed.includes(r.id));
  const [sized, setSized] = useState(0); // on phones and tablets the pills also grow wider, which can change their height
  useStack(list, rows, hushed, sized);
  useEffect(() => () => clearTimeout(soon.current), []);

  // a short wait, so passing by on the way to the bell does not darken the page
  function turn(to: boolean, wait: number) {
    clearTimeout(soon.current);
    soon.current = setTimeout(() => setOpen(to), wait);
  }
  async function close(id: string) {
    const li = list.current!.querySelector<HTMLElement>(`[data-id="${id}"]`)!;
    const bell = document.querySelector('.tools a[href="/staff/alerts"]')!.getBoundingClientRect();
    const own = li.getBoundingClientRect();
    if (!calm()) await li.animate(
      { translate: `${bell.x + bell.width / 2 - own.x - own.width / 2}px ${bell.y + bell.height / 2 - own.y - own.height / 2}px`, scale: 0.08, opacity: [1, 1, 0] },
      { duration: 460, easing: glide, fill: "forwards" },
    ).finished.catch(() => {});
    setHushed((before) => {
      const next = [...before.filter((b) => rows.some((r) => r.id === b)), id]; // forgets the ones already collected
      document.cookie = `hushed=${next.join(".")}; path=/staff; max-age=604800; samesite=lax`;
      return next;
    });
    if (left.length === 1) setOpen(false);
  }

  return (
    <>
      {left.length < rows.length && <i className="lateflag" hidden />}
      {left.length > 0 && (
        <section ref={box} className={open ? "late open" : "late"} aria-label="Late pick-ups"
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && e.target.matches(":focus-visible")) setOpen(false); }}>
          <div className="dim" onClick={() => setOpen(false)} />
          <ul ref={list} onTransitionEnd={(e) => e.target === list.current && e.propertyName === "width" && setSized((n) => n + 1)}
            onPointerEnter={(e) => e.pointerType === "mouse" && turn(true, 140)} onPointerLeave={(e) => e.pointerType === "mouse" && turn(false, 60)}>
            {left.map((r, i) => (
              <li key={r.id} data-id={r.id} inert={!open} style={{ "--i": i, zIndex: 20 - i } as React.CSSProperties}>
                <div>
                  <p><strong><Link href={`/staff/b/${r.code}`} onClick={() => setOpen(false)}>{r.name}</Link></strong> <span><CountUp value={r.text} /></span></p>
                  <a className="alarm" href={r.href} target={r.consent ? "_blank" : undefined} rel="noopener noreferrer"
                    aria-label={r.consent ? `Remind ${r.name} on WhatsApp` : `Call ${r.name}`} title={r.consent ? "Remind on WhatsApp" : "Call customer"}><Icon name={r.consent ? "chat" : "phone"} /></a>
                  <button type="button" className="away" aria-label={`Move ${r.name} to Alerts`} title="Move to Alerts" onClick={() => close(r.id)}><Icon name="cross" /></button>
                </div>
              </li>
            ))}
          </ul>
          {!open && <button type="button" className="cover" aria-label={`Show ${left.length} late ${left.length === 1 ? "pick-up" : "pick-ups"}`}
            onPointerEnter={(e) => e.pointerType === "mouse" && turn(true, 140)} onPointerLeave={(e) => e.pointerType === "mouse" && clearTimeout(soon.current)}
            onClick={(e) => { const keys = e.detail === 0; setOpen(true); if (keys) requestAnimationFrame(() => box.current?.querySelector("a")?.focus()); }} />}
        </section>
      )}
    </>
  );
}
