import Link from "next/link";
import Icon from "./icons";
import Toasts from "./staff/toast";
import ThemeButton from "./theme-button";
import SeeAs from "./see-as";
import { currentStaff } from "@/lib/staff";

/** The frame around every customer page, in the same look as the dashboard. */
export default async function Front({ className, children }: { className?: string; children: React.ReactNode }) {
  const staff = await currentStaff(); // the switcher shows only to people signed in to the dashboard
  return (
    <div className="app front">
      <header>
        <Link className="logo" href="/"><Icon name="bag" /><span>Wekabag <em>Luggage storage · Kenya</em></span></Link>
        <span />
        <div className="tools">
          {staff && <SeeAs current="client" admin={staff.owner} />}
          <Link className="demo" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo</Link>
          <ThemeButton />
        </div>
      </header>
      <main className={className}>{children}</main>
      <Toasts />
    </div>
  );
}
