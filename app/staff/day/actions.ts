"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { currentShop } from "../data";

export async function setGoal(_previous: string, form: FormData): Promise<string> {
  if ((await requireStaff()).role !== "owner") return "Only the owner can set the goal.";
  const goal = Number(form.get("goal"));
  if (!Number.isInteger(goal) || goal < 1 || goal > 10_000_000) return "Enter a whole number in KSh.";
  await db("rpc/set_daily_goal", { p_location: (await currentShop()).id, p_goal: goal });
  revalidatePath("/staff", "layout");
  return "Saved.";
}
