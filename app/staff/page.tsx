import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import Counter from "./counter";
import Overview from "./overview";
import Shell from "./shell";

export const metadata = { title: "Today: Wekabag", robots: { index: false } };

/** The owner sees every shop; staff, and the owner looking as staff, see their counter. */
export default async function Today({ searchParams }: { searchParams: Promise<{ b?: string }> }) {
  const staff = await requireStaff();
  const { b: chosen } = await searchParams;
  if (chosen) redirect(`/staff/b/${encodeURIComponent(chosen)}`);
  return staff.role === "owner"
    ? <Shell staff={staff} active="overview"><Overview /></Shell>
    : <Shell staff={staff} active="today"><Counter /></Shell>;
}
