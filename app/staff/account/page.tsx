import { requireStaff } from "@/lib/staff";
import ThemeButton from "../../theme-button";
import { logout } from "../actions";
import Shell from "../shell";

export const metadata = { title: "Your account: Wekabag", robots: { index: false } };

export default async function Account() {
  const staff = await requireStaff();
  return (
    <Shell staff={staff}>
      <div className="page">
        <h1>Your account</h1>
        <ul>
          <li><span>Name</span><strong>{staff.name}</strong></li>
          <li><span>Role</span><strong>{staff.role === "owner" ? "Owner" : "Staff"}</strong></li>
        </ul>
        <ThemeButton label />
        <form action={logout}><button className="secondary">Sign out</button></form>
      </div>
    </Shell>
  );
}
