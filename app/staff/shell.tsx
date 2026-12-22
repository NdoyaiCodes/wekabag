import { Suspense, ViewTransition } from "react";
import Link from "next/link";
import type { Staff } from "@/lib/staff";
import Icon from "../icons";
import Finder from "./finder";
import { openView } from "./open";
import PopUps from "./pop";
import Toasts from "./toast";
import Unread from "./unread";
import NewAlert from "./new-alert";
import { newBookings } from "./new-bookings";
import Warning from "./warning";
import ThemeButton from "../theme-button";
import SeeAs from "../see-as";

const tabs = [["today", "/staff", "Today"], ["bookings", "/staff/bookings", "Bookings"], ["messages", "/staff/messages", "Messages"], ["reports", "/staff/reports", "Reports"]];
const quick: [string, string, string, "home" | "ticket" | "plus" | "bag" | "chat"][] = [
  ["today", "/staff", "Today", "home"], ["bookings", "/staff/bookings", "Bookings", "bag"],
  ["walkin", "/staff/walk-in", "Walk-in", "plus"], ["ticket", "/staff/ticket", "Scan", "ticket"], ["messages", "/staff/messages", "Messages", "chat"],
];

/** Never holds up or breaks the page around it. */
async function Fresh({ onAlerts }: { onAlerts: boolean }) {
  return <NewAlert first={await newBookings().catch(() => [])} onAlerts={onAlerts} />;
}

export default function Shell({ staff, active, children }: { staff: Staff; active?: string; children: React.ReactNode }) {
  return (
    // handed over from here so every page carries the parts the pop-ups need
    <PopUps openView={openView}>
      <header>
        <Link className="logo" href="/staff"><Icon name="bag" />wekabag</Link>
        <nav aria-label="Main">
          {tabs.map(([key, href, label]) => (
            <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>{label}{key === "messages" && <Suspense><Unread /></Suspense>}</Link>
          ))}
        </nav>
        <div className="tools">
          <Link className="demo" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo</Link>
          <SeeAs className="inhead" current={staff.role === "owner" ? "admin" : "staff"} admin={staff.owner} />
          <Finder />
          <ThemeButton />
          <Link className="icon onphone" href="/staff/reports" aria-label="Reports"><Icon name="chart" /></Link>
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
