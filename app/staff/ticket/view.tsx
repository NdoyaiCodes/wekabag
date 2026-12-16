import { requireStaff } from "@/lib/staff";
import CodeForm from "./form";

export default async function TicketView() {
  await requireStaff();
  return (
      <div className="page">
        <h1>Open a ticket</h1>
        <div className="card">
          <h2>Scan</h2>
          <p>Point your phone&apos;s camera at the customer&apos;s QR code and tap the link that appears.</p>
        </div>
        <CodeForm />
      </div>
  );
}
