"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import Icon from "../icons";
import { readLate } from "./b/[code]/actions";
import { usePop } from "./pop";
import { toast } from "./toast";

export function MarkRead({ code, name, read, small }: { code: string; name: string; read: boolean; small?: boolean }) {
  const { refresh } = usePop();
  const router = useRouter();
  const [busy, setBusy] = useState<boolean | null>(null); // the state it is leaving
  const label = read ? "Mark as unread" : "Mark as read";
  async function press() {
    setBusy(read);
    if (!(await readLate(code, !read).catch(() => false))) {
      setBusy(null);
      return toast("Could not save that. Try again.");
    }
    refresh();
    router.refresh(); // the bell on the page itself
  }
  return (
    <button type="button" className={small ? "act markread" : "secondary"} disabled={busy === read} onClick={press} aria-label={small ? `${label}: ${name}` : undefined} title={small ? label : undefined}>
      {small ? <Icon name={read ? "back" : "tick"} /> : label}
    </button>
  );
}

/** Overdue pick-ups, with the ones already dealt with one tap away. */
export function ReadTabs({ unread, read, children: [todo, done] }: { unread: number; read: number; children: [React.ReactNode, React.ReactNode] }) {
  const [showRead, setShowRead] = useState(false);
  return (
    <>
      <div className="filters readtabs" role="group" aria-label="Overdue pick-ups">
        <button type="button" aria-pressed={!showRead} onClick={() => setShowRead(false)}>Not read {unread}</button>
        <button type="button" aria-pressed={showRead} onClick={() => setShowRead(true)}>Read {read}</button>
      </div>
      {showRead ? done : todo}
    </>
  );
}
