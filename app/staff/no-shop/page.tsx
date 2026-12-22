import Link from "next/link";
import { requireStaff } from "@/lib/staff";

export const metadata = { title: "No shop yet: Wekabag", robots: { index: false } };

/** For staff the owner hasn't given a shop to yet. Uses no shop data, so it can't loop back here. */
export default async function NoShop() {
  const staff = await requireStaff();
  return (
    <main>
      <Link className="logo" href="/staff">wekabag</Link>
      <h1>No shop yet</h1>
      <p className="muted">Hello {staff.name.split(" ")[0]}. You aren&apos;t working at any shop yet. Ask the owner to add you to one on the Team page, then open the dashboard again.</p>
      <Link className="primary" href="/staff">Try again</Link>
    </main>
  );
}
