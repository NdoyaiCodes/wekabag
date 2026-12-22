import Link from "next/link";
import Front from "../front";

export const metadata = { title: "Showcase: Wekabag" };

// A plain map of the three sides of Wekabag, for showing them one by one. No effects on purpose.
const sides = [
  { name: "Client", who: "Travellers who want to leave their bags for a few hours.",
    can: ["Pick a city and a shop", "Choose bags, drop-off and pick-up times", "See the price, charged by the hour", "Pay online or at the shop", "Ticket with QR code, more time, cancel"],
    links: [["Book A Bag", "/book"], ["Home Page", "/"]] },
  { name: "Staff", who: "The person at the counter.",
    can: ["Today's arrivals and pick-ups", "Walk-ins and scanning tickets", "Check bags in with tags and out again", "Take M-Pesa, Airtel or cash", "WhatsApp chats with customers"],
    links: [["Staff Sign In", "/staff/login"]] },
  { name: "Admin", who: "The owner, signed in with the owner account.",
    can: ["Everything staff can do", "Takings, goals and reports", "Shop hours, prices and daily maximum", "Message templates and the team", "Refunds and the end-of-day cash count"],
    links: [["Admin Sign In", "/staff/login"]] },
];

export default function Showcase() {
  return (
    <Front className="showcase">
      <h1>Wekabag Showcase</h1>
      <p className="muted">One booking system, three sides. Everything here is made-up demo data.</p>
      <div className="sides">
        {sides.map((s) => (
          <section key={s.name} className="card">
            <h2>{s.name}</h2>
            <p className="muted">{s.who}</p>
            <ul>{s.can.map((c) => <li key={c}>{c}</li>)}</ul>
            {s.links.map(([label, href], i) => (
              <Link key={label} className={i ? "secondary" : "primary"} href={href}>{label}</Link>
            ))}
          </section>
        ))}
      </div>
    </Front>
  );
}
