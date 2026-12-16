import { requireStaff } from "@/lib/staff";
import Shell from "../shell";

export const metadata = { title: "Ticket: Wekabag", robots: { index: false } };

export default async function Ticket() {
  const staff = await requireStaff();
  return (
    <Shell staff={staff}>
      <div className="page">
        <h1>Open a ticket</h1>
        <div className="card">
          <h2>Scan</h2>
          <p>Point your phone&apos;s camera at the customer&apos;s QR code and tap the link that appears.</p>
        </div>
        <form className="card search" action="/staff/bookings">
          <label>
            Or type the booking code
            <input name="q" required autoComplete="off" autoCapitalize="characters" maxLength={8} />
          </label>
          <button className="primary">Open booking</button>
        </form>
      </div>
    </Shell>
  );
}
