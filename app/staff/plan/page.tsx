import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import PlanView from "./view";

export const metadata = { title: "Day plan: Wekabag", robots: { index: false } };

export default async function Plan() {
  return <Shell staff={await requireStaff()} active="today"><PlanView /></Shell>;
}
