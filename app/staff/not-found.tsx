import Link from "next/link";
import Decode from "./decode";

export default function NotFound() {
  return (
    <main>
      <Link className="logo" href="/staff">wekabag</Link>
      <h1><Decode>Nothing here</Decode></h1>
      <p className="muted">No booking or page matches that address. Look the customer up by name, phone number or code.</p>
      <Link className="primary" href="/staff/bookings">Find the booking</Link>
      <Link className="secondary" href="/staff">Back to Today</Link>
    </main>
  );
}
