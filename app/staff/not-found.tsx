import Link from "next/link";

export default function NotFound() {
  return (
    <main>
      <Link className="logo" href="/staff">wekabag</Link>
      <h1>No booking has that code</h1>
      <p className="muted">Check the code, or look the customer up by name or phone number.</p>
      <Link className="primary" href="/staff/bookings">Find the booking</Link>
      <Link className="secondary" href="/staff">Back to Today</Link>
    </main>
  );
}
