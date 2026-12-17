"use client";

import { useLayoutEffect, useState } from "react";
import { calm } from "@/lib/motion";

const noise = "#%&@$?!<>/*+=0123456789ABCDEFX";
const STEPS = 18, LEAD = 4;

/** Text that arrives as noise and settles letter by letter. The real letters keep their place, so nothing around it moves. */
export default function Decode({ children: text }: { children: string }) {
  const [step, setStep] = useState(STEPS);
  useLayoutEffect(() => {
    if (calm()) return;
    let n = 0;
    setStep(0);
    const tick = setInterval(() => { setStep(++n); if (n >= STEPS) clearInterval(tick); }, 45);
    return () => clearInterval(tick);
  }, [text]);

  if (step >= STEPS) return <span className="decode">{text}</span>;
  const head = Math.floor((step / STEPS) * (text.length + LEAD * 2)) - LEAD;
  return (
    <span className="decode">
      <span aria-hidden="true">
        {[...text].map((c, i) => c === " " ? c
          : i < head ? <span key={i} className={i >= head - LEAD ? "new" : undefined}>{c}</span>
          : <span key={i} className={i < head + LEAD ? undefined : "far"} data-c={noise[Math.floor(Math.random() * noise.length)]}>{c}</span>)}
      </span>
      <span className="sr">{text}</span>
    </span>
  );
}
