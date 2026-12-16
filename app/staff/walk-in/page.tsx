import Link from "next/link";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import WalkInForm from "./form";

export const metadata = { title: "Walk-in: Wekabag staff", robots: { index: false } };

export default async function WalkIn() {
  const staff = await requireStaff();
  const sizes = await db<{ id: number; name: string; daily_price: number }[]>(
    "bag_sizes?select=id,name,daily_price&location_id=eq.1&order=id",
  );
  return (
    <Shell staff={staff}>
    <div className="page">
      <p><Link href="/staff">← Today</Link></p>
      <h1>Walk-in</h1>
      <WalkInForm sizes={sizes} />
    </div>
    </Shell>
  );
}
