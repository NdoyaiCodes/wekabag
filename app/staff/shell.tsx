import { Suspense, ViewTransition } from "react";
import Link from "next/link";
import type { Staff } from "@/lib/staff";
import Icon from "../icons";
import Finder from "./finder";
import { openView } from "./open";
import PopUps from "./pop";
import Toasts from "./toast";
import Unread from "./unread";
import Warning from "./warning";
import ThemeButton from "../theme-button";
import SeeAs from "../see-as";
import NewAlert from "./new-alert";
import { newBookings } from "./new-bookings";
import { Now, ShopLine } from "./shop-line";

const tabs = [["today", "/staff", "Today"], ["bookings", "/staff/bookings", "Bookings"], ["messages", "/staff/messages", "Messages"], ["alerts", "/staff/alerts", "Alerts"], ["reports", "/staff/reports", "Reports"]];
const quick: [string, string, string, "home" | "ticket" | "plus" | "bag" | "chat"][] = [
  ["today", "/staff", "Today", "home"], ["bookings", "/staff/bookings", "Bookings", "bag"],
  ["walkin", "/staff/walk-in", "Walk-in", "plus"], ["ticket", "/staff/ticket", "Scan", "ticket"], ["messages", "/staff/messages", "Messages", "chat"],
];

/** Never holds up or breaks the page around it. */
async function Fresh({ onAlerts }: { onAlerts: boolean }) {
  return <NewAlert first={await newBookings().catch(() => [])} onAlerts={onAlerts} />;
}

export default function Shell({ staff, active, children }: { staff: Staff; active?: string; children: React.ReactNode }) {
  const admin = staff.role === "owner";
  return (
    // handed over from here so every page carries the parts the pop-ups need
    <PopUps openView={openView}>
      <header className="top">
        <div className="brand">
          <Link className="logo" href="/staff"><Icon name="bag" /><span>Wekabag <em>{admin ? "// Owner" : "// Staff desk"}</em></span></Link>
          <Suspense><ShopLine name={staff.name} /></Suspense>
        </div>
        <Finder wide />
        <nav aria-label="Main">
          {tabs.map(([key, href, label]) => (
            <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>{label}{key === "messages" && <Suspense><Unread /></Suspense>}</Link>
          ))}
        </nav>
        <div className="tools">
          <SeeAs className="inhead" current={admin ? "admin" : "staff"} admin={staff.owner} />
          <Suspense><Now /></Suspense>
          <Link className="demo" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo</Link>
          <ThemeButton />
          <Link className="icon" href="/staff/alerts" aria-label="Alerts"><Icon name="bell" /></Link>
          <Link className="icon" href="/staff/account" aria-label={`Settings, ${staff.name}`}><Icon name="user" /></Link>
        </div>
      </header>
      <ViewTransition enter="page" exit="page" default="none">{children}</ViewTransition>
      <Suspense><Warning /></Suspense>
      <Suspense><Fresh onAlerts={active === "alerts"} /></Suspense>
      <Toasts />
      <nav className="dock" aria-label="Quick actions">
        {quick.map(([key, href, label, icon]) => (
          <Link key={key} href={href} aria-current={active === key ? "page" : undefined}><Icon name={icon} />{label}{key === "messages" && <Suspense><Unread /></Suspense>}</Link>
        ))}
      </nav>
    </PopUps>
  );
}
