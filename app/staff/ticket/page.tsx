import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import TicketView from "./view";

export const metadata = { title: "Ticket: Wekabag", robots: { index: false } };

export default async function Ticket() {
  return <Shell staff={await requireStaff()} active="ticket"><TicketView /></Shell>;
}
