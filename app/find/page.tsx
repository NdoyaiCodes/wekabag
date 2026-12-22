import Link from "next/link";
import Front from "../front";
import { FindForm } from "../account/forms";

export const metadata = { title: "Find my booking: Wekabag", robots: { index: false } };

export default function Find() {
  return (
    <Front className="account">
      <h1>Find my booking</h1>
      <p className="muted">Use the code on your ticket and the phone number you booked with. Or <Link href="/account">sign in</Link> to see all your bookings.</p>
      <FindForm />
    </Front>
  );
}
