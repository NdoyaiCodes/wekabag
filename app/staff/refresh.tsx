"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Keeps a page up to date by itself while someone is looking at it. */
export default function Refresh() {
  const router = useRouter();
  useEffect(() => {
    const tick = setInterval(() => !document.hidden && router.refresh(), 30_000);
    return () => clearInterval(tick);
  }, [router]);
  return null;
}
