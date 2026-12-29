import Link from "next/link";
import Icon from "./icons";
import Toasts from "./staff/toast";
import ThemeButton from "./theme-button";

/** The frame around every customer page, in the same look as the dashboard. */
export default async function Front({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="app front">
      <header>
        <Link className="logo" href="/"><span className="mark"><Icon name="bag" /></span><span>Wekabag<small>Luggage storage · Kenya</small></span></Link>
        <div className="tools">
          <nav className="destinations" aria-label="Choose a page">
            <Link className="link" href="/book">Book</Link>
            <Link className="link" href="/staff">Staff</Link>
            <Link className="link" href="/staff/admin">Admin</Link>
          </nav>
          <Link className="link" href="/find">Find my booking</Link>
          <Link className="link" href="/account">Account</Link>
          <Link className="link" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo info</Link>
          <ThemeButton />
        </div>
      </header>
      <main className={className}>{children}</main>
      <Toasts />
    </div>
  );
}
