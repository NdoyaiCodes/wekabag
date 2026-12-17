import Link from "next/link";
import Icon from "./icons";
import Toasts from "./staff/toast";
import ThemeButton from "./theme-button";

/** The frame around every customer page, in the same look as the dashboard. */
export default function Front({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div className="app front">
      <header>
        <Link className="logo" href="/"><Icon name="bag" />wekabag</Link>
        <span />
        <div className="tools">
          <Link className="demo" href="/credits" title="No real bookings or payments. Photo and weather credits.">Demo</Link>
          <ThemeButton />
        </div>
      </header>
      <main className={className}>{children}</main>
      <Toasts />
    </div>
  );
}
