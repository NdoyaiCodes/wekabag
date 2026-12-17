import { requireStaff } from "@/lib/staff";
import CodeForm from "./form";
import Scan from "./scan";

export default async function TicketView() {
  await requireStaff();
  return (
    <div className="page">
      <h1>Open a ticket</h1>
      <Scan />
      <CodeForm />
    </div>
  );
}
