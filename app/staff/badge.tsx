"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import CountUp from "./count-up";
import { toast } from "./toast";

/** The unread count. When it goes up while someone works elsewhere, a message says so. */
export default function Badge({ count }: { count: number }) {
  const before = useRef(count);
  const path = usePathname();
  useEffect(() => {
    if (count > before.current && path !== "/staff/messages") toast("New customer message", { id: "message", icon: "chat", href: "/staff/messages" });
    before.current = count;
  }, [count, path]);
  return count > 0 && <b className="badge" aria-label={`${count} unread`}><CountUp value={count} /></b>;
}
