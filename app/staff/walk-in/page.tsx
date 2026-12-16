import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import WalkInView from "./view";

export const metadata = { title: "Walk-in: Wekabag staff", robots: { index: false } };

export default async function WalkIn() {
  return <Shell staff={await requireStaff()} active="walkin"><WalkInView /></Shell>;
}
