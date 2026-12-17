"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { calm, glide } from "@/lib/motion";
import Icon from "../icons";
import CountUp from "./count-up";
import { mark } from "./marks";
import { useStack } from "./toast";

export type Late = { code: string; name: string; text: string; href: string; consent: boolean };

/** Late pick-ups as a small stack under the bell. Pointing at it drops them down over a darkened page. An opened or closed one leaves the stack and waits in Alerts until it is marked as read. */
export default function LateStack({ rows, waiting }: { rows: Late[]; waiting: boolean }) {
  const [hushed, setHushed] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const left = rows.filter((r) => !hushed.includes(r.code));
  const [sized, setSized] = useState(0); // on phones and tablets the pills also grow wider, which can change their height
  useStack(list, rows, hushed, sized);
  useEffect(() => () => clearTimeout(soon.current), []);

  function leave(code: string) {
    mark("hushed", code);
    setHushed((now) => [...now, code]);
  }
  // pop.tsx says when a pill has become a pop-up
  useEffect(() => {
    const seen = (e: Event) => {
      const code = (e.target as HTMLElement).dataset?.code;
      if (!code) return;
      clearTimeout(soon.current);
      setOpen(false);
      leave(code);
    };
    document.addEventListener("popped", seen);
    return () => document.removeEventListener("popped", seen);
  }, []);

  // a short wait, so passing by on the way to the bell does not darken the page
  function turn(to: boolean, wait: number) {
    clearTimeout(soon.current);
    soon.current = setTimeout(() => setOpen(to), wait);
  }
  async function close(code: string) {
    const li = list.current!.querySelector<HTMLElement>(`[data-code="${code}"]`)!;
    const bell = document.querySelector('.tools a[href="/staff/alerts"]')!.getBoundingClientRect();
    const own = li.getBoundingClientRect();
    if (!calm()) await li.animate(
      { translate: `${bell.x + bell.width / 2 - own.x - own.width / 2}px ${bell.y + bell.height / 2 - own.y - own.height / 2}px`, scale: 0.08, opacity: [1, 1, 0] },
      { duration: 460, easing: glide, fill: "forwards" },
    ).finished.catch(() => {});
    leave(code);
    if (left.length === 1) setOpen(false);
  }

  return (
    <>
      {(waiting || left.length < rows.length) && <i className="lateflag" hidden />}
      {left.length > 0 && (
        <section ref={box} className={open ? "late open" : "late"} aria-label="Late pick-ups"
          onKeyDown={(e) => { if (e.key === "Escape") setOpen(false); }}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget) && e.target.matches(":focus-visible")) setOpen(false); }}>
          <div className="dim" onClick={() => setOpen(false)} />
          <ul ref={list} onTransitionEnd={(e) => e.target === list.current && e.propertyName === "width" && setSized((n) => n + 1)}
            onPointerEnter={(e) => e.pointerType === "mouse" && turn(true, 140)} onPointerLeave={(e) => e.pointerType === "mouse" && turn(false, 60)}>
            {left.map((r, i) => (
              <li key={r.code} data-code={r.code} inert={!open} style={{ "--i": i, zIndex: 20 - i } as React.CSSProperties}>
                <div>
                  <p><strong><Link href={`/staff/b/${r.code}`} onClick={() => leave(r.code)}>{r.name}</Link></strong> <span><CountUp value={r.text} /></span></p>
                  {r.consent ? <Link className="alarm" href={r.href} onClick={() => leave(r.code)} aria-label={`Message ${r.name}`} title="Message customer"><Icon name="chat" /></Link>
                    : <a className="alarm" href={r.href} aria-label={`Call ${r.name}`} title="Call customer"><Icon name="phone" /></a>}
                  <button type="button" className="away" aria-label={`Move ${r.name} to Alerts`} title="Move to Alerts" onClick={() => close(r.code)}><Icon name="cross" /></button>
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
