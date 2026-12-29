import Link from "next/link";
import { Suspense } from "react";
import { db } from "@/lib/server";
import type { Staff } from "@/lib/staff";
import { isOpen } from "@/lib/stats";
import Icon, { type IconName } from "../icons";
import SeeAs from "../see-as";
import { logout } from "./actions";
import { currentShop, shops } from "./data";
import { Fold } from "./fold";
import ShopPick from "./shop-pick";
import Unread from "./unread";
import { publicDemoAccess } from "@/lib/staff";

/** Open critical incidents at this shop, as a red count on Incidents. */
async function Critical() {
  const shop = await currentShop();
  const rows = await db<{ id: number }[]>(`incidents?location_id=eq.${shop.id}&severity=eq.critical&status=in.(open,under_review,awaiting_customer)&select=id&limit=99`).catch(() => []);
  return rows.length > 0 && <b className="badge red" aria-label={`${rows.length} critical`}>{rows.length}</b>;
}

type Item = [key: string, href: string, label: string, icon: IconName];

/** Which shop this device works for, with its street and whether it is open now. Never holds up or breaks the menu. */
async function Place() {
  const [shop, all] = await Promise.all([currentShop(), shops()]);
  const open = isOpen(shop, Date.now());
  return (
    <div className="place-pick">
      <i className={open ? "dot" : "dot shut"} aria-hidden="true" />
      <ShopPick shops={all.map(({ id, city, name }) => ({ id, city, name }))} current={shop.id} />
      <span>{shop.address} · {open ? `open till ${shop.closes_at.slice(0, 5)}` : `opens ${shop.opens_at.slice(0, 5)}`}</span>
    </div>
  );
}

/** Late pick-ups at this shop, as a red count on Alerts. */
async function Late() {
  const shop = await currentShop();
  const now = Date.now();
  const rows = await db<{ pick_at: string }[]>(`bookings?status=eq.stored&location_id=eq.${shop.id}&select=pick_at&limit=500`).catch(() => []);
  const late = rows.filter((b) => Date.parse(b.pick_at) < now).length;
  return late > 0 && <b className="badge red" aria-label={`${late} late`}>{late}</b>;
}

const initials = (name: string) => name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

/** The main menu down the left: every page one click away, the current one lit. */
export default function SideMenu({ staff, active }: { staff: Staff; active?: string }) {
  const owner = staff.role === "owner";
  const work: Item[] = [
    ["today", owner ? "/staff/today" : "/staff", "Today", "home"],
    ["bookings", "/staff/bookings", "Bookings", "bag"],
    ["walkin", "/staff/walk-in", "Walk-in", "plus"],
    ["ticket", "/staff/ticket", "Scan ticket", "ticket"],
    ["messages", "/staff/messages", "Messages", "chat"],
    ["alerts", "/staff/alerts", "Alerts", "bell"],
    ["shelf", "/staff/shop", "Shelf map", "map"],
    ["incidents", "/staff/incidents", "Incidents", "flag"],
  ];
  if (publicDemoAccess) work.push(["shifts", "/staff/shifts", "Team shifts", "team"]);
  const business: Item[] = owner
    ? [["overview", "/staff", "All shops", "grid"], ["shops", "/staff/locations", "Shops", "pin"], ["reports", "/staff/reports", "Reports", "chart"], ["admin", "/staff/admin", "Admin", "flag"], ["team", "/staff/account#Team", "Team", "team"], ["settings", "/staff/account", "Settings", "gear"]]
    : [["shops", "/staff/locations", "Shops", "pin"], ["reports", "/staff/reports", "Reports", "chart"], ["settings", "/staff/account", "Settings", "gear"]];
  const link = ([key, href, label, icon]: Item) => (
    <Link key={key} href={href} title={label} aria-current={active === key ? "page" : undefined}>
      <Icon name={icon} /><span>{label}</span>
      {key === "messages" && <Suspense><Unread /></Suspense>}
      {key === "alerts" && <Suspense><Late /></Suspense>}
      {key === "incidents" && <Suspense><Critical /></Suspense>}
    </Link>
  );
  return (
    <aside className="menu" aria-label="Main menu">
      <Link className="logo" href="/staff"><span className="mark"><Icon name="bag" /></span><span>Wekabag</span></Link>
      <Suspense fallback={<div className="place-pick" />}><Place /></Suspense>
      <p className="group">Work</p>
      <nav aria-label="Work">{work.map(link)}</nav>
      <p className="group">{owner ? "Business" : "Shop"}</p>
      <nav aria-label={owner ? "Business" : "Shop"}>{business.map(link)}</nav>
      <div className="spacer" />
      <SeeAs current={owner ? "admin" : "staff"} admin={staff.owner} />
      <div className="me">
        <Link className="av" href="/staff/account" aria-label={`Settings, ${staff.name}`}>{initials(staff.name)}</Link>
        <div><b>{staff.name}</b><span>{publicDemoAccess ? "Demo preview · no sign-in" : owner ? "Owner" : staff.owner ? "Owner, as staff" : "Staff · on duty"}</span></div>
        {!publicDemoAccess && <form action={logout}><button className="icon" aria-label="Log out" title="Log out"><Icon name="out" /></button></form>}
      </div>
      <Fold />
    </aside>
  );
}
