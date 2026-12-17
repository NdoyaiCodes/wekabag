"use client";

import { useLayoutEffect, useRef } from "react";
import { calm, rolls } from "@/lib/motion";

/** A number whose digits roll like an odometer, from zero on arrival and from the old figure when it changes. */
export default function CountUp({ value }: { value: number }) {
  const from = useRef(0);
  const box = useRef<HTMLSpanElement>(null);
  const text = value.toLocaleString("en-GB");
  useLayoutEffect(() => {
    const start = from.current;
    from.current = value;
    if (start === value || calm()) return;
    const strips = rolls(start, value);
    let running: { roll: Animation; digit: HTMLElement }[] = [];
    // one frame later: a pop-up is not on screen yet, and a hidden number cannot roll
    const soon = requestAnimationFrame(() => {
      running = [...box.current!.querySelectorAll<HTMLElement>(".digit")].flatMap((digit, i) => {
        if (!strips[i]) return [];
        digit.dataset.roll = strips[i];
        const lines = strips[i].split("\n").length;
        const ends = [`translateY(${(-100 * (lines - 1)) / lines}%)`, "none"];
        const roll = digit.animate(
          { transform: value > start ? ends.reverse() : ends, filter: ["blur(0)", `blur(${lines > 6 ? 1.5 : 0.5}px)`, "blur(0)", "blur(0)"] },
          { duration: 750 + i * 90, easing: "cubic-bezier(0.3, 0.1, 0.15, 1)", pseudoElement: "::after" },
        );
        roll.onfinish = () => { delete digit.dataset.roll; };
        return [{ roll, digit }];
      });
    });
    return () => {
      cancelAnimationFrame(soon);
      running.forEach(({ roll, digit }) => { roll.cancel(); delete digit.dataset.roll; });
    };
  }, [value]);
  return (
    <span className="odo">
      <span aria-hidden="true" ref={box}>
        {[...text].map((c, i) => (/\d/.test(c) ? <span className="digit" key={text.length - i}>{c}</span> : c))}
      </span>
      <span className="sr">{text}</span>
    </span>
  );
}
