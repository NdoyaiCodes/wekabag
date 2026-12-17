"use client";

import Link from "next/link";
import { useLayoutEffect, useRef, useState } from "react";

export type Item = { key: string | number; href: string; title: string; detail: string; right: string; label?: string; alert?: string };
const STEP = 20;

/** Larger screens show one page at a time, with `fill` as many rows as the window has room for. Phones add 20 at a time. */
export default function Paged({ items, perPage, columns, fill }: { items: Item[]; perPage: number; columns?: boolean; fill?: boolean }) {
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
  }, [fill, perPage, columns]);

  const last = Math.max(Math.ceil(items.length / size) - 1, 0);
  const page = Math.min(wanted, last); // the list can shrink while someone is on its last page
  return (
    <>
      <ul className={columns ? "columns" : undefined} ref={list}>
        {items.map((item, i) => (
          <li key={item.key} className={`rowlink${Math.floor(i / size) === page ? "" : " off"}${i < shown ? "" : " later"}`}>
            <span>
              <strong><Link href={item.href}>{item.title}</Link></strong>
              <span className="muted">{item.detail}{item.alert && <> · <b className="error">{item.alert}</b></>}</span>
            </span>
            <span className="price">{item.label && <small className="muted">{item.label}</small>}{item.right}</span>
          </li>
        ))}
      </ul>
      {items.length > shown && <button type="button" className="secondary morerows" onClick={() => setShown(shown + STEP)}>Show {Math.min(STEP, items.length - shown)} more</button>}
      {last > 0 && (
        <p className="pager">
          <button type="button" className="act" disabled={page === 0} onClick={() => setPage(page - 1)}>‹ Back</button>
          <span role="status">Page {page + 1} of {last + 1}</span>
          <button type="button" className="act" disabled={page === last} onClick={() => setPage(page + 1)}>Next ›</button>
        </p>
      )}
    </>
  );
}
