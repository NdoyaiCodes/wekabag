import Link from "next/link";
import type { Staff } from "@/lib/staff";
import Icon from "../icons";
import Finder from "./finder";
import ThemeButton from "../theme-button";

const tabs = [["today", "/staff", "Today"], ["bookings", "/staff/bookings", "Bookings"], ["reports", "/staff/reports", "Reports"]];

export default function Shell({ staff, active, children }: { staff: Staff; active?: string; children: React.ReactNode }) {
  return (
    <div className="app">
      <header>
        <Link className="logo" href="/staff"><Icon name="bag" />wekabag</Link>
        <nav aria-label="Main">
          {tabs.map(([key, href, label]) => (
            <Link key={key} href={href} aria-current={active === key ? "page" : undefined}>{label}</Link>
          ))}
        </nav>
        <div className="tools">
          <Link className="demo" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo</Link>
          <Finder />
          <ThemeButton />
          <Link className="icon" href="/staff/alerts" aria-label="Alerts"><Icon name="bell" /></Link>
          <Link className="icon" href="/staff/account" aria-label={`Your account, ${staff.name}`}><Icon name="user" /></Link>
        </div>
      </header>
      {children}
      <nav className="dock" aria-label="Quick actions">
        <Link href="/staff"><Icon name="home" />Today</Link>
        <Link className="main" href="/staff/ticket"><Icon name="ticket" />Ticket</Link>
        <Link href="/staff/walk-in"><Icon name="plus" />Walk-in</Link>
        <Link href="/staff/bookings"><Icon name="search" />Find</Link>
      </nav>
    </div>
  );
}
