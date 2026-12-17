import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { dayAndTime, words } from "@/lib/stats";
import Decode from "../decode";
import { currentShop } from "../data";
import type { Event } from "../feed";
import Filters from "../filters";
import Paged from "../paged";
import Refresh from "../refresh";
import Shell from "../shell";

export const metadata = { title: "Live activity: Wekabag", robots: { index: false } };

const views = { all: "All", walkin: "Walk-ins", web: "Website check-ins", mobile: "Mobile check-ins", pickups: "Pick-ups" };
const only: Record<keyof typeof views, string> = {
  all: "",
  walkin: "&action=eq.checked_in&bookings.source=eq.walk_in",
  web: "&action=eq.checked_in&bookings.source=eq.web",
  mobile: "&action=eq.checked_in&bookings.source=eq.mobile",
  pickups: "&action=eq.checked_out",
};
const from = { walk_in: "Walk-in", web: "Website", mobile: "Mobile" };

export default async function Activity({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const staff = await requireStaff();
  const asked = (await searchParams).view;
  const view = (asked && Object.hasOwn(views, asked) ? asked : "all") as keyof typeof views;
  const shop = await currentShop();
  // shortcut: the newest 200, add dates to choose from when staff need to look further back
  const events = await db<(Event & { bookings: { source: keyof typeof from } })[]>(
    `events?select=id,action,created_at,bookings!inner(code,customer_name,source)&bookings.location_id=eq.${shop.id}&created_at=lte.${new Date().toISOString()}${only[view]}&order=created_at.desc,id.desc&limit=200`,
  );
  return (
    <Shell staff={staff}>
      <div className="page wide">
        <div className="head"><h1><Decode>Live activity</Decode></h1><span className="muted">{shop.name}, {shop.city} <span className="pulse" aria-hidden="true" /></span></div>
        <Filters label="Filter activity" base="/staff/activity" options={views} active={view} />
        {events.length ? (
          <Paged key={view} perPage={12} columns fill items={events.map((e) => ({
            key: e.id, href: `/staff/b/${e.bookings.code}`, title: e.bookings.customer_name,
            detail: `${words[e.action] ?? e.action.replaceAll("_", " ")} · ${from[e.bookings.source]}`, right: dayAndTime(e.created_at),
          }))} />
        ) : <p className="muted">Nothing here yet.</p>}
        <Refresh />
      </div>
    </Shell>
  );
}
