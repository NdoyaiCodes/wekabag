"use client";

import Link from "next/link";
import { useState } from "react";

export type Item = { key: string | number; href: string; title: string; detail: string; right: string; label?: string; alert?: string };

/** On larger screens shows one page at a time; phones show the whole list as before. */
export default function Paged({ items, perPage, columns }: { items: Item[]; perPage: number; columns?: boolean }) {
  const [wanted, setPage] = useState(0);
  const last = Math.max(Math.ceil(items.length / perPage) - 1, 0);
  const page = Math.min(wanted, last); // the list can shrink while someone is on its last page
  return (
    <>
      <ul className={columns ? "columns" : undefined}>
        {items.map((item, i) => (
          <li key={item.key} className={`rowlink${Math.floor(i / perPage) === page ? "" : " off"}`}>
            <span>
              <strong><Link href={item.href}>{item.title}</Link></strong>
              <span className="muted">{item.detail}{item.alert && <> · <b className="error">{item.alert}</b></>}</span>
            </span>
            <span className="price">{item.label && <small className="muted">{item.label}</small>}{item.right}</span>
          </li>
        ))}
      </ul>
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
