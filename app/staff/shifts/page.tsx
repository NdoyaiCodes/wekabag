import { requireStaff } from "@/lib/staff";
import Shell from "../shell";
import { ShiftRoster } from "./roster";

export const metadata = { title: "Team shifts: Wekabag", robots: { index: false } };

export default async function Shifts() {
  const staff = await requireStaff();
  return (
    <Shell staff={staff} active="shifts">
      <div className="page wide">
        <div className="head"><h1>Team shifts</h1></div>
        <ShiftRoster />
      </div>
    </Shell>
  );
}
