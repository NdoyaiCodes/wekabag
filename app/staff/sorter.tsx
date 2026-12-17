"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { arrange, calm, glide } from "@/lib/motion";

export type Part = { id: string; label: string; node: React.ReactNode };
type Drag = { el: HTMLElement; places: DOMRect[]; slots: HTMLElement[]; at: number; to: number; x: number; y: number; lastX: number; lastY: number; tilt: number; idle?: ReturnType<typeof setTimeout> };

/** Pick a card up by its grip and it lifts, leans with the movement and the others make room. Arrow keys work too. */
export default function Sorter({ name, className, items, saved }: { name: string; className: string; items: Part[]; saved: string }) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [order, setOrder] = useState(saved);
  const [said, setSaid] = useState("");
  const parts = arrange(items.map((p) => p.id), order).map((id) => items.find((p) => p.id === id)!);
  const shown = () => ([...box.current!.children] as HTMLElement[]).filter((el) => el.dataset.id && el.getClientRects().length);

  // everything glides from where it is seen now to where it belongs
  function settle(next: HTMLElement[]) {
    const before = next.map((el) => el.getBoundingClientRect());
    const ids = next.map((el) => el.dataset.id!);
    box.current!.classList.add("sorted");
    box.current!.classList.remove("sorting");
    next.forEach((el) => { el.style.translate = el.style.rotate = ""; });
    flushSync(() => setOrder(ids.join(".")));
    document.cookie = `order-${name}=${ids.join(".")}; path=/staff; max-age=31536000; samesite=lax`;
    next.forEach((el, i) => {
      const after = el.getBoundingClientRect();
      const [x, y] = [before[i].x - after.x, before[i].y - after.y];
      const done = () => el.classList.remove("lifted");
      if (calm() || (Math.abs(x) < 1 && Math.abs(y) < 1)) return done();
      el.animate({ translate: [`${x}px ${y}px`, "0 0"] }, { duration: 420, easing: glide }).finished.then(done, done);
    });
  }
  function step(el: HTMLElement, label: string, by: number) {
    const slots = shown(), at = slots.indexOf(el), to = at + by;
    if (to < 0 || to >= slots.length) return;
    slots.splice(at, 1);
    slots.splice(to, 0, el);
    settle(slots);
    el.querySelector<HTMLElement>(":scope > .grip")!.focus();
    setSaid(`${label} moved to place ${to + 1} of ${slots.length}.`);
  }

  function down(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || drag.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = e.currentTarget.parentElement!, slots = shown();
    drag.current = { el, slots, places: slots.map((s) => s.getBoundingClientRect()), at: slots.indexOf(el), to: slots.indexOf(el), x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, tilt: 0 };
    box.current!.classList.add("sorting");
    el.classList.add("lifted");
  }
  function move(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const [x, y] = [e.clientX - d.x, e.clientY - d.y];
    d.el.style.translate = `${x}px ${y}px`;
    if (!calm()) {
      const push = (e.clientX - d.lastX + (e.clientY - d.lastY) * 0.6) * 0.5;
      d.tilt = d.tilt * 0.75 + Math.max(-4, Math.min(4, push)) * 0.25;
      d.el.style.rotate = `${d.tilt.toFixed(2)}deg`;
      clearTimeout(d.idle);
      d.idle = setTimeout(() => { d.tilt = 0; if (drag.current === d) d.el.style.rotate = "0deg"; }, 90);
    }
    [d.lastX, d.lastY] = [e.clientX, e.clientY];
    const middle = (r: DOMRect) => [r.x + r.width / 2, r.y + r.height / 2];
    const [cx, cy] = middle(d.places[d.at]);
    const far = d.places.map((r) => { const [a, b] = middle(r); return Math.hypot(cx + x - a, cy + y - b); });
    const to = far.indexOf(Math.min(...far));
    if (to === d.to) return;
    d.to = to;
    next(d).forEach((el, i) => {
      if (el === d.el) return;
      const home = d.places[d.slots.indexOf(el)], now = d.places[i];
      el.style.translate = `${now.x - home.x}px ${now.y - home.y}px`;
    });
  }
  const next = (d: Drag) => { const rest = d.slots.filter((s) => s !== d.el); rest.splice(d.to, 0, d.el); return rest; };
  function drop(keep: boolean) {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    clearTimeout(d.idle);
    settle(keep ? next(d) : d.slots);
  }

  return (
    <div className={`${className} sort`} ref={box}>
      {parts.map(({ id, label, node }) => (
        <div key={id} data-id={id} className={`slot s-${id}`}>
          {node}
          <button type="button" className="grip" aria-label={`Move ${label}. Drag, or use the arrow keys.`} title="Drag to move"
            onPointerDown={down} onPointerMove={move} onPointerUp={() => drop(true)} onPointerCancel={() => drop(false)}
            onKeyDown={(e) => {
              const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
              if (e.key === "Escape" && drag.current) { e.preventDefault(); e.stopPropagation(); drop(false); }
              else if (by && !drag.current) { e.preventDefault(); step(e.currentTarget.parentElement!, label, by); }
            }}>
            <svg viewBox="0 0 22 8" aria-hidden="true">{[3, 11, 19].flatMap((x) => [1.5, 6.5].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.4" />))}</svg>
          </button>
        </div>
      ))}
      <p className="sr" role="status">{said}</p>
    </div>
  );
}
