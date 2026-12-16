"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { requireStaff } from "@/lib/staff";
import { shops } from "./data";

/** Remembers which shop this device is looking at. */
export async function switchShop(id: number) {
  await requireStaff();
  if (!(await shops()).some((s) => s.id === id)) return;
  (await cookies()).set("shop", String(id), { httpOnly: true, secure: true, sameSite: "lax", path: "/staff", maxAge: 31536000 });
  revalidatePath("/staff", "layout");
}
