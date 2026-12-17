import { requireStaff } from "@/lib/staff";
import Decode from "../decode";
import CodeForm from "./form";
import Scan from "./scan";

export default async function TicketView() {
  await requireStaff();
  return (
    <div className="page">
      <h1><Decode>Open a ticket</Decode></h1>
      <Scan />
      <CodeForm />
    </div>
  );
}
