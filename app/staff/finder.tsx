"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Icon from "../icons";
import { find, type Match } from "./find";

/** Quick search from any staff page: the button, or Cmd/Ctrl + K. */
export default function Finder() {
  const box = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Match[] | null>(null);

  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (!box.current?.open) box.current?.showModal();
      }
    };
    addEventListener("keydown", open);
    return () => removeEventListener("keydown", open);
  }, []);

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

  function open(code: string) {
    box.current?.close();
    setQ("");
    router.push(matchMedia("(min-width: 700px)").matches ? `/staff?b=${code}` : `/staff/b/${code}`, { scroll: false });
  }

  return (
    <>
      <button type="button" className="icon finder" aria-label="Quick search (Command or Control K)" onClick={() => box.current?.showModal()}>
        <Icon name="search" />
      </button>
      <dialog ref={box} className="finderbox" aria-label="Quick search">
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
        <button type="button" className="act" onClick={() => box.current?.close()}>Close</button>
      </dialog>
    </>
  );
}
