"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { fieldTime, ksh } from "@/lib/stats";
import { usePop } from "./staff/pop";
import { toast } from "./staff/toast";

export type Changed = { error?: string; extra?: number; total?: number };

/** A later pick-up, with its price shown before anything is saved. Used by customers and at the counter. */
export default function MoreTime({ pick, change }: { pick: string; change: (pick: string, save: boolean) => Promise<Changed> }) {
  const now = fieldTime(pick);
  const [to, setTo] = useState("");
  const [answer, setAnswer] = useState<Changed | null>(null);
  const [pending, start] = useTransition();
  const { refresh } = usePop();
  const router = useRouter();
  useEffect(() => {
    setAnswer(null);
    if (!to) return;
    let stale = false;
    const wait = setTimeout(() => {
      change(to, false).catch((): Changed => ({ error: "No connection. Try again." })).then((a) => !stale && setAnswer(a));
    }, 250);
    return () => { stale = true; clearTimeout(wait); };
  }, [to]); // eslint-disable-line react-hooks/exhaustive-deps -- `change` is a new function on every visit to the server

  const save = () => start(async () => {
    const result = await change(to, true).catch((): Changed => ({ error: "No connection. Try again." }));
    if (result.error) return setAnswer(result);
    setTo("");
    toast("Pick-up time changed.");
    refresh();
    router.refresh();
  });
  return (
    <div className="stay">
      <div className="presets" role="group" aria-label="More time">
        {[1, 2, 4].map((h) => {
          const at = fieldTime(Date.parse(pick) + h * 36e5);
          return <button key={h} type="button" className="act" aria-pressed={to === at} onClick={() => setTo(at)}>+{h} {h === 1 ? "hour" : "hours"}</button>;
        })}
      </div>
      <label>New pick-up<input type="datetime-local" value={to} min={now} onChange={(e) => setTo(e.target.value)} /></label>
      <p className={answer?.error ? "error" : "muted"} role="status">
        {!to ? "Choose a time to see the price." : !answer ? "Checking…" : answer.error ?? (answer.extra ? `${ksh(answer.extra)} more` : "No extra cost")}
      </p>
      <button type="button" className="primary" disabled={pending || !answer || !!answer.error} onClick={save}>{pending ? "Saving…" : "Change pick-up time"}</button>
    </div>
  );
}
