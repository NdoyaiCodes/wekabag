"use client";

import { useTransition } from "react";
import { switchShop } from "./places";
import { usePop } from "./pop";

/** Moves this device to the shop a booking belongs to, and shows the booking again. */
export default function GoShop({ id, name }: { id: number; name: string }) {
  const { refresh } = usePop();
  const [pending, start] = useTransition();
  return <button type="button" className="primary" disabled={pending} onClick={() => start(async () => { await switchShop(id); refresh(); })}>{pending ? "Switching…" : `Switch to ${name}`}</button>;
}
