import Link from "next/link";
import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import Shell from "../../shell";
import NewShop from "./form";

export const metadata = { title: "Add a shop: Wekabag", robots: { index: false } };

export default async function AddShop() {
  const staff = await requireStaff();
  if (staff.role !== "owner") redirect("/staff/locations");
  return (
    <Shell staff={staff} active="shops">
      <div className="page">
        <div className="head"><h1>Add a shop</h1><Link className="btn ghost sm" href="/staff/locations">Back to shops</Link></div>
        <NewShop />
      </div>
    </Shell>
  );
}
