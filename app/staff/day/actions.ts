"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import type { Saved } from "../account/actions";
import { currentShop } from "../data";

export async function countCash(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  const typed = String(form.get("counted") ?? "").trim();
  const shop = await currentShop();
  if (Number(form.get("shop")) !== shop.id) return { error: "You are now viewing a different shop. Close this and open it again." };
  if (!/^\d{1,8}$/.test(typed)) return { error: "Enter the cash as a whole number in KSh." };
  await db("rpc/count_cash", { p_location: shop.id, p_staff: staff.user_id, p_counted: Number(typed) });
  revalidatePath("/staff", "layout");
  return { done: "Cash count saved." };
}
