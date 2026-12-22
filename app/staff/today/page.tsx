import { requireStaff } from "@/lib/staff";
import Counter from "../counter";
import Shell from "../shell";

export const metadata = { title: "Today: Wekabag", robots: { index: false } };

/** The counter of the chosen shop, for the owner too. */
export default async function Today() {
  return <Shell staff={await requireStaff()} active="today"><Counter /></Shell>;
}
