import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense, ViewTransition } from "react";
import type { Staff } from "@/lib/staff";
import Icon, { type IconName } from "../icons";
import ThemeButton from "../theme-button";
import Finder from "./finder";
import { MenuButton, Scrim } from "./fold";
import SideMenu from "./menu";
import NewAlert from "./new-alert";
import { newBookings } from "./new-bookings";
import { openView } from "./open";
import PopUps from "./pop";
import { Hello, Now } from "./shop-line";
import Toasts from "./toast";
import Unread from "./unread";
import Warning from "./warning";

/** Never holds up or breaks the page around it. */
async function Fresh({ onAlerts }: { onAlerts: boolean }) {
  return <NewAlert first={await newBookings().catch(() => [])} onAlerts={onAlerts} />;
}

/** The frame of every staff page: the side menu, the top bar, and on phones a bottom bar. */
export default async function Shell({ staff, active, children }: { staff: Staff; active?: string; children: React.ReactNode }) {
  const fold = (await cookies()).get("menu")?.value;
  const owner = staff.role === "owner";
  const quick: [string, string, string, IconName][] = [
    ["today", owner ? "/staff/today" : "/staff", "Today", "home"], ["bookings", "/staff/bookings", "Bookings", "bag"],
    ["walkin", "/staff/walk-in", "Walk-in", "plus"], ["ticket", "/staff/ticket", "Scan", "ticket"], ["messages", "/staff/messages", "Messages", "chat"],
  ];
  return (
    // handed over from here so every page carries the parts the pop-ups need
    <PopUps openView={openView} className={fold === "folded" ? "folded" : fold === "open" ? "unfolded" : ""}>
      <SideMenu staff={staff} active={active} />
      <Scrim />
      <div className="work">
        <header className="top">
          <MenuButton />
          <Suspense fallback={<p className="hello" />}><Hello overview={active === "overview"} /></Suspense>
          <Finder wide />
          <Suspense><Now /></Suspense>
          <ThemeButton />
          <Link className="icon" href="/staff/alerts" aria-label="Alerts"><Icon name="bell" /></Link>
        </header>
        <ViewTransition enter="page" exit="page" default="none">{children}</ViewTransition>
      </div>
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
