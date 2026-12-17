"use client";

import { useLayoutEffect, useRef } from "react";
import { calm, rolls, spins } from "@/lib/motion";

/** Digits that roll like an odometer when they arrive and when they change. Takes a whole number, or words with numbers in them ("Fri 18 Dec, 09:30"). */
export default function CountUp({ value }: { value: number | string }) {
  const from = useRef<number | string | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const text = typeof value === "number" ? value.toLocaleString("en-GB") : value;
  useLayoutEffect(() => {
    const before = from.current;
    from.current = value;
    const odo = box.current?.parentElement;
    if (!odo || calm()) return;
    let running: { roll: Animation; digit: HTMLElement }[] = [];
    const stop = () => running.splice(0).forEach(({ roll, digit }) => { roll.cancel(); delete digit.dataset.roll; });
    const play = (start: number | string | null, delay = 0) => {
      stop();
      if (!odo.getClientRects().length) return; // on another page of a list, or in a pop-up that is still closed
      const strips = typeof value === "number" ? rolls(Number(start), value) : spins(start as string | null, value);
      const up = typeof value === "string" || value > Number(start);
      running = [...box.current!.querySelectorAll<HTMLElement>(".digit")].flatMap((digit, i) => {
        if (!strips[i]) return [];
        digit.dataset.roll = strips[i];
        const lines = strips[i].split("\n").length;
        const ends = [`translateY(${(-100 * (lines - 1)) / lines}%)`, "none"];
        const roll = digit.animate(
          { transform: up ? ends.reverse() : ends, filter: ["blur(0)", `blur(${lines > 6 ? 1.5 : 0.5}px)`, "blur(0)", "blur(0)"] },
          { duration: 750 + Math.min(i, 5) * 90, delay, fill: "backwards", easing: "cubic-bezier(0.3, 0.1, 0.15, 1)", pseudoElement: "::after" },
        );
        roll.onfinish = () => { delete digit.dataset.roll; };
        return [{ roll, digit }];
      });
    };
    const soon = before === value ? 0 : requestAnimationFrame(() => play(before));
    // a pop-up says when the row this number is in arrives
    const cue = (e: globalThis.Event) => { cancelAnimationFrame(soon); play(null, (e as CustomEvent<number>).detail); };
    odo.addEventListener("roll", cue);
    return () => { cancelAnimationFrame(soon); odo.removeEventListener("roll", cue); stop(); };
  }, [value]);
  if (!/\d/.test(text)) return text;
  return (
    <span className="odo">
      <span aria-hidden="true" ref={box}>
        {text.split(/(\s+)/).map((word, w, all) => (/\d/.test(word) ? (
          <span className="word" key={all.length - w}>{[...word].map((c, i) => (/\d/.test(c) ? <span className="digit" key={word.length - i}>{c}</span> : c))}</span>
        ) : word))}
      </span>
      <span className="sr">{text}</span>
    </span>
  );
}
