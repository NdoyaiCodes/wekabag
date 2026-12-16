import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import Details from "../../details";
import Shell from "../../shell";

export const metadata = { title: "Booking: Wekabag staff", robots: { index: false } };

export default async function StaffBooking({ params }: { params: Promise<{ code: string }> }) {
  const staff = await requireStaff();
  const details = await Details({ code: (await params).code.toUpperCase() });
  if (!details) notFound();
  return (
    <Shell staff={staff} active="bookings">
      <div className="page wide">
        <p><Link href="/staff">← Today</Link></p>
        {details}
      </div>
    </Shell>
  );
}
