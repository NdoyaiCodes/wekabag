"use client";

import Link from "next/link";
import { useState } from "react";

export type Row = {
  code: string; name: string; phone: string; time: string; bags: string;
  group: "overdue" | "arriving" | "storage" | "missed" | "collected";
  sub: string; chip: string; tone: "ok" | "warn" | "bad" | "plain" | "done"; action: string | null; note?: string; call?: boolean;
};

const groups: [Row["group"], string][] = [["overdue", "Late pick-up"], ["arriving", "Arriving"], ["storage", "In storage"], ["missed", "Did not arrive"], ["collected", "Collected"]];
const tabs: [string, string, Row["group"][]][] = [
  ["all", "All", ["overdue", "arriving", "storage", "missed", "collected"]], ["arriving", "Arrivals", ["arriving", "missed"]],
  ["storage", "In storage", ["storage"]], ["overdue", "Late", ["overdue"]], ["collected", "Collected", ["collected"]],
];

/** Everyone the counter deals with today, in the order they need attention. */
export default function Queue({ rows }: { rows: Row[] }) {
  const [tab, setTab] = useState("all");
  const shown = tabs.find(([key]) => key === tab)![2];
  const firstArrival = rows.find((r) => r.group === "arriving")?.code;
  return (
    <>
      <div className="tabs" role="group" aria-label="Show">
        {tabs.map(([key, label, take]) => (
          <button key={key} type="button" aria-pressed={tab === key} onClick={() => setTab(key)}>{label} ({rows.filter((r) => take.includes(r.group)).length})</button>
        ))}
      </div>
      <div className="rows">
        {groups.filter(([g]) => shown.includes(g)).map(([g, label]) => {
          const these = rows.filter((r) => r.group === g);
          if (!these.length) return null;
          return (
            <div key={g} role="list" aria-label={label}>
              <p className="grouphead">{label}</p>
              {these.map((r) => (
                <div role="listitem" key={r.code} className={r.code === firstArrival ? "qrow first" : "qrow"}>
                  <span className="t">{r.time}</span>
                  <span className="av" aria-hidden="true">{r.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase()}</span>
                  <Link className="n" href={`/staff/b/${r.code}`}>{r.name}<small>{r.sub}</small></Link>
                  <span className="c">{r.code}</span>
                  <span className="p">{r.phone}</span>
                  <span className="b">{r.bags}</span>
                  <span className={`chip ${r.tone}`}>{r.chip}</span>
                  {r.call ? <a className="btn bad" href={`tel:${r.phone}`}>{r.action}</a>
                    : r.action ? <Link className={r.tone === "bad" ? "btn bad" : r.code === firstArrival ? "btn main" : "btn ghost"} href={`/staff/b/${r.code}`}>{r.action}</Link>
                    : <span className="note">{r.note}</span>}
                </div>
              ))}
            </div>
          );
        })}
        {!rows.some((r) => shown.includes(r.group)) && <p className="muted empty">Nothing here today.</p>}
      </div>
    </>
  );
}
