"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_SECONDS } from "@/lib/session";
import { requireStaff, VIEW } from "@/lib/staff";

/** Moves between the customer site and the dashboard. Only the owner can switch to the staff view, and back. */
export async function seeAs(view: string) {
  if (view === "book") redirect("/book");
  const staff = await requireStaff();
  const jar = await cookies();
  if (view === "staff" && staff.owner) jar.set(VIEW, "staff", { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_SECONDS });
  else jar.delete(VIEW);
  redirect(view === "admin" ? "/staff/admin" : "/staff");
}
