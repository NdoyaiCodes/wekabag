import Link from "next/link";
import { requireStaff } from "@/lib/staff";
import { currentShop, sizes } from "../data";
import Shell from "../shell";
import WalkInForm from "./form";

export const metadata = { title: "Walk-in: Wekabag staff", robots: { index: false } };

export default async function WalkIn() {
  const staff = await requireStaff();
  const shop = await currentShop();
  return (
    <Shell staff={staff}>
    <div className="page walkin">
      <p><Link href="/staff">← Today</Link></p>
      <h1>Walk-in</h1>
      <p className="muted">{shop.name}, {shop.city}</p>
      <WalkInForm sizes={await sizes(shop.id)} />
    </div>
    </Shell>
  );
}
