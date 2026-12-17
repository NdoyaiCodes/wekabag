"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allow, db } from "@/lib/server";
import { changePassword, endSessions, requireStaff, signOut } from "@/lib/staff";
import { currentShop, sizes } from "../data";

export type Saved = { error?: string; done?: string };
const saved = (done = "Saved."): Saved => { revalidatePath("/staff", "layout"); return { done }; };

export async function saveName(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 60) return { error: "Enter a name of up to 60 letters." };
  await db("rpc/rename_staff", { p_staff: staff.user_id, p_name: name });
  return saved();
}

export async function savePassword(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  const current = String(form.get("current") ?? "");
  const next = String(form.get("next") ?? "");
  if (next.length < 12 || next.length > 72) return { error: "Use 12 to 72 characters for the new password." };
  if (next !== String(form.get("again") ?? "")) return { error: "The two new passwords are not the same." };
  if (next === current) return { error: "Choose a password you are not using now." };
  if (!(await allow("password", 5, "10 minutes"))) return { error: "Too many tries. Wait 10 minutes and try again." };
  const result = await changePassword(staff, current, next);
  if (result === "wrong") return { error: "The current password is not right." };
  if (result === "refused") return { error: "That password was not accepted. Try a longer or less common one." };
  return { done: "Password changed. Other devices are signed out." };
}

export async function signOutEverywhere() {
  await endSessions(await requireStaff());
  await signOut();
  redirect("/staff/login");
}

const problems: Record<string, string> = {
  hours: "Closing time must be after opening time.",
  days: "Keep the shop open on at least one day.",
  goal: "Enter the daily goal as a whole number in KSh.",
  prices: "Every price must be a whole number from KSh 1.",
};

export async function saveShop(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  const shop = await currentShop();
  // another tab may have moved to a different shop since this form was opened
  if (Number(form.get("shop")) !== shop.id) return { error: "You are now viewing a different shop. Close Settings and open it again." };
  const [opens, closes] = [String(form.get("opens")), String(form.get("closes"))];
  if (![opens, closes].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return { error: "Choose an opening and a closing time." };
  const whole = (name: string) => { const n = Number(form.get(name)); return Number.isInteger(n) && n > 0 && n <= 10_000_000 ? n : 0; };
  const result = await db<{ error?: string }>("rpc/save_shop", {
    p_location: shop.id, p_opens: opens, p_closes: closes, p_goal: whole("goal"),
    p_closed: [1, 2, 3, 4, 5, 6, 7].filter((day) => form.has(`closed-${day}`)),
    p_prices: Object.fromEntries((await sizes(shop.id)).map((s) => [s.id, whole(`price-${s.id}`)])),
  });
  return result.error ? { error: problems[result.error] ?? "Could not save that." } : saved();
}

export async function saveNote(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  const shop = await currentShop();
  if (Number(form.get("shop")) !== shop.id) return { error: "You are now viewing a different shop. Close Settings and open it again." };
  const note = String(form.get("note") ?? "").trim();
  if (!note || note.length > 300) return { error: "Write a note of up to 300 characters." };
  await db("rpc/save_note", { p_location: shop.id, p_note: note });
  return saved();
}

export async function setActive(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  const id = String(form.get("staff"));
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "That person was not found." };
  const done = await db<boolean | null>("rpc/set_staff_active", { p_staff: id, p_active: form.get("active") === "yes" });
  return done ? saved("Done.") : { error: "An owner cannot be locked out here." };
}
