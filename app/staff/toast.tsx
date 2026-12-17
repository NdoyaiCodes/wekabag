"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { calm, glide } from "@/lib/motion";
import Icon from "../icons";
import Tick from "./tick";

type Note = { id: string; text: string; detail?: string; icon: "tick" | "chat" | "bell"; href?: string; stay: number };
let notes: Note[] = [];
let count = 0;
const none: Note[] = [];
const listeners = new Set<() => void>();
const arrived = new Set<string>(); // so moving to another page does not play them in again
const put = (next: Note[]) => { notes = next; listeners.forEach((tell) => tell()); };
const listen = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };

/** A short message at the bottom of the screen. The same id replaces the one already there. */
export function toast(text: string, more: Partial<Note> = {}) {
  const id = more.id ?? `t${++count}`;
  put([{ icon: "tick" as const, stay: 5000, ...more, id, text }, ...notes.filter((n) => n.id !== id)].slice(0, 5));
}

/** Tells the styles how tall each card in a stack is and what lies before it. */
export function useStack(list: React.RefObject<HTMLUListElement | null>, ...changes: unknown[]) {
  useLayoutEffect(() => {
    if (!list.current) return;
    let below = 0;
    ([...list.current.children] as HTMLElement[]).forEach((li, i) => {
      const tall = li.firstElementChild!.scrollHeight;
      if (i === 0) list.current!.style.setProperty("--front", `${tall}px`);
      li.style.setProperty("--tall", `${tall}px`);
      li.style.setProperty("--below", `${below}px`);
      below += tall + 8;
    });
    list.current.style.setProperty("--all", `${Math.max(below - 8, 0)}px`);
  }, changes); // eslint-disable-line react-hooks/exhaustive-deps -- the caller names what changes the heights
}

/** New messages land in front and older ones tuck in behind. Pointing at the stack fans it out and stops the clock. */
export default function Toasts() {
  const all = useSyncExternalStore(listen, () => notes, () => none);
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const newest = all[0]?.id;

  // a popover sits above everything; a pop-up opened later would cover it, so it steps forward again
  useEffect(() => {
    const el = box.current!;
    if (el.matches(":popover-open")) el.hidePopover();
    el.showPopover();
  }, [newest]);
  useStack(list, all);
  useEffect(() => { if (!all.length) setOpen(false); }, [all]);

  return (
    <div className="toasts" popover="manual" ref={box}>
      <ul ref={list} role="status" className={open ? "open" : undefined} onPointerEnter={() => setOpen(true)} onPointerLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)} onBlur={() => setOpen(false)}>
        {all.map((note, i) => <One key={note.id} note={note} place={i} held={open} />)}
      </ul>
    </div>
  );
}

function One({ note, place, held }: { note: Note; place: number; held: boolean }) {
  const li = useRef<HTMLLIElement>(null);
  const close = useCallback(async () => {
    if (!calm()) await li.current?.animate({ opacity: 0, translate: "0 24px" }, { duration: 260, easing: "ease-in", fill: "forwards" }).finished.catch(() => {});
    arrived.delete(note.id);
    put(notes.filter((n) => n.id !== note.id));
  }, [note.id]);
  useLayoutEffect(() => {
    if (arrived.has(note.id)) return;
    arrived.add(note.id);
    if (!calm()) li.current!.animate({ opacity: [0, 1], translate: ["0 90px", "0 0"] }, { duration: 520, easing: glide });
  }, [note.id]);
  useEffect(() => {
    if (held) return;
    const away = setTimeout(close, note.stay);
    return () => clearTimeout(away);
  }, [held, note, close]);
  return (
    <li ref={li} style={{ "--i": place, zIndex: 9 - place } as React.CSSProperties}>
      <div>
        {note.icon === "tick" ? <Tick /> : <span className="sign"><Icon name={note.icon} /></span>}
        <p><strong>{note.text}</strong>{note.detail && <small>{note.detail}</small>}</p>
        {note.href && <Link className="act" href={note.href} onClick={close}>Open</Link>}
        <button type="button" className="icon" aria-label="Close message" onClick={close}><Icon name="cross" /></button>
      </div>
    </li>
  );
}
