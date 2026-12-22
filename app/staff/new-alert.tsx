"use client";

import { useEffect, useState } from "react";
import { dayAndTime } from "@/lib/stats";
import { newBookings, type Fresh } from "./new-bookings";
import { tell } from "./notice";
import { toast } from "./toast";

const SEEN = "newSeen"; // the newest booking this device has already announced
const READ = "newRead"; // the newest booking this device has looked at in Alerts

/** Pops up each new online booking, from any shop, while the dashboard is open, and keeps a dot on the bell until Alerts is opened. */
export default function NewAlert({ first, onAlerts }: { first: Fresh[]; onAlerts?: boolean }) {
  const [rows, setRows] = useState(first);
  const [dot, setDot] = useState(false);

  // asks again every 30 seconds while the page is in front
  useEffect(() => {
    const tick = setInterval(() => { if (!document.hidden) newBookings().then(setRows).catch(() => {}); }, 30_000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    const at = (b: Fresh) => Date.parse(b.created_at);
    const newest = rows.length ? at(rows[0]) : 0;
    // the first visit on a device starts from now, instead of announcing a whole day at once
    const seen = Number(localStorage.getItem(SEEN)) || Date.now();
    rows.filter((b) => at(b) > seen).slice(0, 3).reverse().forEach((b) => {
      const text = `New booking: ${b.customer_name}, ${b.locations.name}`;
      const detail = `${b.booking_bags.length} ${b.booking_bags.length === 1 ? "bag" : "bags"}, drop-off ${dayAndTime(b.drop_at)}`;
      tell(`${text}. ${detail}.`);
      toast(text, { id: `new-${b.code}`, icon: "bell", detail, href: `/staff/b/${b.code}`, stay: 12_000 });
    });
    localStorage.setItem(SEEN, String(Math.max(seen, newest)));
    if (onAlerts && newest) localStorage.setItem(READ, String(newest));
    setDot(newest > (Number(localStorage.getItem(READ)) || 0) && !onAlerts);
  }, [rows, onAlerts]);

  return dot ? <i className="newflag" hidden /> : null;
}
