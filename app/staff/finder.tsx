"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "../icons";
import { find, type Match } from "./find";
import { useGrow, usePop } from "./pop";

/** Quick search from any staff page: the button, or Cmd/Ctrl + K. */
export default function Finder({ wide }: { wide?: boolean }) {
  const { inner, show, hide, props } = useGrow();
  const button = useRef<HTMLButtonElement>(null);
  const pop = usePop();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Match[] | null>(null);

  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show(button.current);
      }
    };
    addEventListener("keydown", open);
    return () => removeEventListener("keydown", open);
  }, [show]);

  useEffect(() => {
    setFound(null);
    if (q.trim().length < 3) return;
    let stale = false;
    const wait = setTimeout(() => {
      find(q).then((rows) => !stale && setFound(rows)).catch(() => !stale && setFound([]));
    }, 300);
    return () => {
      stale = true;
      clearTimeout(wait);
    };
  }, [q]);

  async function open(code: string) {
    await hide();
    setQ("");
    if (!pop.open(`/staff/b/${code}`, button.current)) router.push(`/staff/b/${code}`);
  }

  return (
    <>
      <button ref={button} type="button" className={wide ? "finder wide" : "icon finder"} aria-label="Quick search (Command or Control K)" onClick={() => show(button.current)}>
        <Icon name="search" />{wide && <><span>Search booking, phone or name</span><kbd>⌘K</kbd></>}
      </button>
      <dialog {...props} className="finderbox" aria-label="Quick search">
        <div ref={inner}>
        <form onSubmit={(e) => { e.preventDefault(); if (found?.[0]) open(found[0].code); }}>
          <label>
            Name, phone number or code
            <input autoFocus value={q} maxLength={50} autoComplete="off" onChange={(e) => setQ(e.target.value)} />
          </label>
        </form>
        <p className="muted" role="status">
          {found ? found.length === 5 ? "First 5 matches" : `${found.length || "No"} ${found.length === 1 ? "match" : "matches"}` : q.trim().length < 3 ? "Type at least 3 characters." : "Searching…"}
        </p>
        {found?.map((m) => (
          <button type="button" key={m.code} className="match" onClick={() => open(m.code)}>
            <strong>{m.name}</strong><span className="muted">{m.detail}</span>
          </button>
        ))}
        <button type="button" className="act" onClick={hide}>Close</button>
        </div>
      </dialog>
    </>
  );
}
