import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import DayView from "./view";

export const metadata = { title: "End of day: Wekabag", robots: { index: false } };

export default async function Day() {
  return <Shell staff={await requireStaff()} active="today"><DayView /></Shell>;
}
