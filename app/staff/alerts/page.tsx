import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import AlertsView from "./view";

export const metadata = { title: "Alerts: Wekabag", robots: { index: false } };

export default async function Alerts() {
  return <Shell staff={await requireStaff()} active="alerts"><AlertsView /></Shell>;
}
