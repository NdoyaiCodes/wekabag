"use client";

import { useEffect, useState } from "react";
import { time } from "@/lib/stats";

/** The time in Nairobi, kept current. */
export default function Clock({ start }: { start: number }) {
  const [now, setNow] = useState(start);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(tick);
  }, []);
  return <time dateTime={new Date(now).toISOString()}>{time(new Date(now).toISOString())}</time>;
}
