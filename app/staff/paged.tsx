"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { calm, glide, leaving } from "@/lib/motion";
import CountUp from "./count-up";
import Swipe, { type Action } from "./swipe";

export type Item = { key: string | number; href: string; title: string; detail: string; right: string; label?: string; alert?: string; actions?: Action[]; tool?: React.ReactNode };
const STEP = 20;

/** Larger screens show one page at a time, with `fill` as many rows as the window has room for. Phones add 20 at a time. */
export default function Paged({ items: latest, perPage, columns, fill, empty }: { items: Item[]; perPage: number; columns?: boolean; fill?: boolean; empty?: string }) {
  const [given, setGiven] = useState(latest);
  const [items, setItems] = useState(latest); // a row that has left stays here until it has folded away
  if (given !== latest) {
    setGiven(latest);
    setItems(leaving(items, latest));
  }
  const gone = (key: Item["key"]) => !latest.some((item) => item.key === key);
  const [wanted, setPage] = useState(0);
  const [size, setSize] = useState(perPage);
  const [shown, setShown] = useState(STEP);
  const list = useRef<HTMLUListElement>(null);
  useLayoutEffect(() => {
    if (!fill) return;
    const measure = () => {
      const ul = list.current;
      const row = ul?.querySelector<HTMLElement>("li:not(.off)");
      if (!ul || !row) return;
      const room = innerHeight - (ul.getBoundingClientRect().top + scrollY) - 76; // the page buttons and the edge below them
      setSize(Math.max(perPage, (columns ? 2 : 1) * Math.floor((room + 8) / (row.offsetHeight + 8))));
    };
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
  }, [fill, perPage, columns, items.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps -- an empty list has no row to measure

  useEffect(() => {
    const keys = items.filter((item) => !latest.some((l) => l.key === item.key)).map((item) => String(item.key));
    if (keys.length) fold(list.current!, keys).then(() => setItems((now) => now.filter((item) => !keys.includes(String(item.key)))));
  }, [items, latest]);

  if (items.length === 0) return <p className="muted">{empty}</p>;
  const last = Math.max(Math.ceil(items.length / size) - 1, 0);
  const page = Math.min(wanted, last); // the list can shrink while someone is on its last page
  return (
    <>
      <ul className={columns ? "columns" : undefined} ref={list}>
        {items.map((item, i) => (
          <Swipe key={item.key} data-key={item.key} inert={gone(item.key)} actions={item.actions} className={`rowlink${Math.floor(i / size) === page ? "" : " off"}${i < shown ? "" : " later"}`}>
            <span>
              <strong><Link href={item.href}><CountUp value={item.title} /></Link></strong>
              <span className="muted"><CountUp value={item.detail} />{item.alert && <> · <b className="error"><CountUp value={item.alert} /></b></>}</span>
            </span>
            <span className="price">{item.label && <small className="muted">{item.label}</small>}<CountUp value={item.right} /></span>
            {item.tool}
          </Swipe>
        ))}
      </ul>
      {items.length > shown && <button type="button" className="secondary morerows" onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, items.length - shown)} more</button>}
      {last > 0 && (
        <p className="pager">
          <button type="button" className="act" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Back</button>
          <span role="status"><CountUp value={`Page ${page + 1} of ${last + 1}`} /></span>
          <button type="button" className="act" disabled={page === last} onClick={() => setPage(page + 1)}>Next ›</button>
        </p>
      )}
    </>
  );
}

/** Rows that left the list turn red, crumple shut, and the rest close the gap. */
async function fold(ul: HTMLElement, keys: string[]) {
  const all = ([...ul.children] as HTMLElement[]).filter((li) => li.getClientRects().length);
  const going = all.filter((li) => keys.includes(li.dataset.key!));
  if (!going.length || calm()) return;
  const over = ul.closest(".app")?.querySelector<HTMLDialogElement>(":scope > dialog[open]");
  if (over && !over.contains(ul)) await new Promise((seen) => over.addEventListener("close", seen, { once: true })); // wait until the list can be seen again
  if (!ul.isConnected) return;
  await Promise.all(going.map((li) => li.animate({ backgroundColor: "color-mix(in srgb, var(--danger) 26%, var(--surface))" }, { duration: 320, easing: "ease-out", fill: "forwards" }).finished)).catch(() => {});
  const place = (li: HTMLElement) => [li.offsetLeft, li.offsetTop, li.offsetWidth, li.offsetHeight];
  const staying = all.filter((li) => !going.includes(li) && li.isConnected);
  const before = staying.map(place);
  going.map((li) => [li, place(li)] as const).forEach(([li, [left, top, width, height]]) =>
    Object.assign(li.style, { position: "absolute", left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`, zIndex: "-1" }));
  staying.forEach((li, i) => {
    const [x, y] = place(li);
    if (before[i][0] !== x) li.animate({ opacity: [0, 1] }, { duration: 460, easing: "ease-out" }); // a new column: flying there would cross the other rows
    else if (before[i][1] !== y) li.animate({ translate: [`0 ${before[i][1] - y}px`, "0 0"] }, { duration: 460, easing: glide });
  });
  await Promise.all(going.map((li) => li.animate(
    { transform: ["perspective(700px) rotateX(0)", "perspective(700px) rotateX(-84deg)"], filter: ["brightness(1)", "brightness(0.45)"], opacity: [1, 1, 0], transformOrigin: ["50% 0", "50% 0"] },
    { duration: 400, easing: glide, fill: "forwards" },
  ).finished)).catch(() => {});
}
