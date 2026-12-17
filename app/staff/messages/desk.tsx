"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { canReply, steps, type Chat, type Message } from "@/lib/chat";
import { dayAndTime, dayKey, time } from "@/lib/stats";
import Decode from "../decode";
import Icon from "../../icons";
import CountUp from "../count-up";
import Swipe from "../swipe";
import { drafts, look, reply } from "./actions";
import type { Ready } from "./ready";

const states: Record<string, string> = {
  queued: "Sending…", sent: "Sent", delivered: "Delivered", read: "Read", failed: "Not sent", preview: "Not sent (demo)",
};
const when = (at: string) => (dayKey(at) === dayKey(Date.now()) ? time(at) : dayAndTime(at));

/** The chat list on one side, the open chat on the other. Phones show one at a time. */
export default function Desk({ first, start, given }: { first: Chat[]; start: Chat | null; given: Ready | null }) {
  const router = useRouter();
  const [chats, setChats] = useState(first);
  const [open, setOpen] = useState<Chat | null>(start);
  const [thread, setThread] = useState<Message[] | null>(null);
  const [text, setText] = useState(given?.messages.find((t) => t.chosen && t.step === given.step)?.body ?? "");
  const [ready, setReady] = useState(given);
  const [step, setStep] = useState<string>(given?.step ?? "booked");
  const own = useRef(""); // what was typed before a template took its place
  const [waiting, setWaiting] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const phone = open?.phone ?? null;
  const current = useRef(phone);
  const end = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const asked = current.current;
    try {
      const desk = await look(asked);
      if (asked !== current.current) return; // another chat was opened meanwhile
      setChats(desk.chats);
      if (asked) setThread(desk.thread);
    } catch { /* offline for a moment: the next round tries again */ }
  }, []);

  useEffect(() => {
    current.current = phone;
    refresh();
    const tick = setInterval(() => !document.hidden && refresh(), 10_000);
    return () => clearInterval(tick);
  }, [phone, refresh]);

  // the count in the menu follows once a chat has been read
  const unread = chats.reduce((n, c) => n + c.unread, 0);
  const counted = useRef(unread);
  useEffect(() => {
    if (counted.current !== unread) router.refresh();
    counted.current = unread;
  }, [unread, router]);

  const newest = thread?.[thread.length - 1]?.id;
  const jumped = useRef<string | null>(null);
  useLayoutEffect(() => {
    const box = end.current;
    if (!box || !thread) return;
    // a chat opens at its newest message; later ones glide into view
    box.scrollTo({ top: box.scrollHeight, behavior: jumped.current === phone && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant" });
    jumped.current = phone;
  }, [newest, waiting, phone]); // eslint-disable-line react-hooks/exhaustive-deps

  function pick(chat: Chat | null) {
    if (chat && chat.phone === phone) return;
    setOpen(chat);
    setThread(null);
    setText("");
    setError("");
    own.current = "";
    setReady(null);
    jumped.current = null;
    if (chat?.code) drafts(chat.code).then((found) => {
      if (current.current !== chat.phone) return;
      setReady(found);
      setStep(found?.step ?? "booked");
    }, () => {}); // without them, a message can still be typed
  }
  function use(body: string) {
    if (text === body) return setText(own.current); // pressed again: back to what was typed
    if (!ready?.messages.some((t) => t.body === text)) own.current = text;
    setText(body);
  }
  async function send() {
    const body = text.trim();
    if (!body || waiting || !phone) return;
    setWaiting(body);
    setText("");
    setError("");
    const result = await reply(phone, body).catch(() => ({ error: "No connection. Try again." }));
    if (current.current !== phone) return setWaiting("");
    await refresh();
    setWaiting("");
    if (result.error) {
      setError(result.error);
      setText(body);
    }
  }

  const live = chats.find((c) => c.phone === phone) ?? open;
  const shown = chats.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q.trim().toLowerCase()));
  const free = live && canReply(live.last_in, Date.now());

  return (
    <div className={phone ? "desk chatting" : "desk"}>
      <section className="card people" aria-label="Chats">
        <div className="head"><h1><Decode>Messages</Decode></h1><span className="muted"><CountUp value={chats.length} /> {chats.length === 1 ? "chat" : "chats"}</span></div>
        <input type="search" aria-label="Search chats by name or number" placeholder="Search name or number" value={q} maxLength={50} onChange={(e) => setQ(e.target.value)} />
        <ul>
          {shown.map((c) => (
            <Swipe key={c.phone} actions={c.code ? [{ href: `/staff/b/${c.code}`, label: "Booking", icon: "bag" }] : []}>
              <button type="button" aria-current={c.phone === phone ? "true" : undefined} onClick={() => pick(c)}>
                <span className="who"><strong>{c.name}</strong><small>{when(c.at)}</small></span>
                <span className="last"><span className="muted">{c.incoming ? "" : "You: "}{c.body}</span>{c.unread > 0 && c.phone !== phone && <b aria-label={`${c.unread} unread`}><CountUp value={c.unread} /></b>}</span>
              </button>
            </Swipe>
          ))}
        </ul>
        {shown.length === 0 && <p className="muted">{q ? "No chat matches." : "No messages yet. New ones appear here by themselves."}</p>}
      </section>

      <section className="card thread" aria-label={live ? `Chat with ${live.name}` : "Chat"}>
        {live ? (
          <>
            <div className="head">
              <button type="button" className="icon back" aria-label="Back to all chats" onClick={() => pick(null)}><Icon name="back" /></button>
              <div className="name"><h2><Decode>{live.name}</Decode></h2><span className="muted">{live.phone}</span></div>
              {live.code && <Link className="act" href={`/staff/b/${live.code}`}>Booking ›</Link>}
            </div>
            <div className="lines" ref={end} role="log" aria-label="Messages" tabIndex={0} key={live.phone}>
              {thread?.map((m, i) => (
                <div key={m.id} className={m.incoming ? "line" : "line ours"}>
                  {(i === 0 || dayKey(thread[i - 1].created_at) !== dayKey(m.created_at)) && <small className="dayline">{dayKey(m.created_at) === dayKey(Date.now()) ? "Today" : dayAndTime(m.created_at).split(",")[0]}</small>}
                  <p>{m.body}</p>
                  <small className={m.status === "failed" ? "error" : "muted"}>{time(m.created_at)}{m.incoming ? "" : ` · ${states[m.status] ?? m.status}`}</small>
                </div>
              ))}
              {waiting && <div className="line ours"><p>{waiting}</p><small className="muted">Sending…</small></div>}
              {thread?.length === 0 && !waiting && <p className="muted">No messages with {live.name} yet.</p>}
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            {thread && (
              <form className="compose" onSubmit={(e) => { e.preventDefault(); if (free) send(); }}>
                {!free && <p className="muted">{live.last_in ? "It has been over 24 hours since they wrote" : "They have not written yet"}, so WhatsApp only allows this from your own phone or computer. The button opens it with your text filled in.</p>}
                {ready && (
                  <div className="ready" role="group" aria-label="Ready-made messages">
                    <select aria-label="Step in the customer's journey" value={step} onChange={(e) => setStep(e.target.value)}>
                      {steps.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                    </select>
                    {ready.messages.filter((t) => t.step === step).map((t) => (
                      <button key={t.id} type="button" aria-pressed={text === t.body} onClick={() => use(t.body)}>{t.name}</button>
                    ))}
                  </div>
                )}
                <textarea aria-label={`Message to ${live.name}`} placeholder="Write a message" rows={1} maxLength={4096} value={text} onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (free && e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
                {free ? <button className="primary" disabled={!text.trim() || !!waiting}>Send</button>
                  : <a className="primary" href={`https://wa.me/${live.phone.slice(1)}${text.trim() ? `?text=${encodeURIComponent(text.trim())}` : ""}`} target="_blank" rel="noopener noreferrer">Open in WhatsApp</a>}
              </form>
            )}
          </>
        ) : (
          <div className="empty"><Icon name="chat" /><h2>Choose a chat</h2><p className="muted">Customer messages to the shop&apos;s WhatsApp number open here.</p></div>
        )}
      </section>
    </div>
  );
}
