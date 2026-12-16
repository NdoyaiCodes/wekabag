"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Counts to the number on arrival, and from the old number to the new one when it changes. */
export default function CountUp({ value }: { value: number }) {
  const from = useRef(0);
  const [shown, setShown] = useState(value);
  useLayoutEffect(() => {
    const start = from.current;
    from.current = value;
    const still = document.documentElement.classList.contains("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || start === value) return setShown(value);
    const began = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const done = Math.min(Math.max((t - began) / 700, 0), 1);
      setShown(Math.round(start + (value - start) * (1 - (1 - done) ** 3)));
      if (done < 1) frame = requestAnimationFrame(step);
    };
    step(began);
    frame = requestAnimationFrame(step);
    const finish = setTimeout(() => setShown(value), 900); // hidden tabs get no frames
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(finish);
    };
  }, [value]);
  return <>{shown.toLocaleString("en-GB")}</>;
}
