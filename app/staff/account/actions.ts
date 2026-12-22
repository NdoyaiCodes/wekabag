"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { steps, unknownField } from "@/lib/chat";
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
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const shop = await currentShop();
  // another tab may have moved to a different shop since this form was opened
  if (Number(form.get("shop")) !== shop.id) return { error: "You are now viewing a different shop. Close Settings and open it again." };
  const [opens, closes] = [String(form.get("opens")), String(form.get("closes"))];
  if (![opens, closes].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return { error: "Choose an opening and a closing time." };
  const whole = (name: string) => { const n = Number(form.get(name)); return Number.isInteger(n) && n > 0 && n <= 10_000_000 ? n : 0; };
  const day = whole("day");
  if (day < 1 || day > 24) return { error: "Charge between 1 and 24 hours a day." };
  const result = await db<{ error?: string }>("rpc/save_shop", {
    p_staff: staff.user_id, p_location: shop.id, p_opens: opens, p_closes: closes, p_goal: whole("goal"),
    p_closed: [1, 2, 3, 4, 5, 6, 7].filter((day) => form.has(`closed-${day}`)),
    p_prices: Object.fromEntries((await sizes(shop.id)).map((s) => [s.id, whole(`price-${s.id}`)])),
  });
  if (result.error) return { error: problems[result.error] ?? "Could not save that." };
  await db("rpc/set_day_hours", { p_staff: staff.user_id, p_location: shop.id, p_hours: day });
  return saved();
}

const refused: Record<string, string> = {
  gone: "That message was deleted. Close Settings and open it again.",
  full: "Each step can hold 8 messages. Delete one first.",
  last: "Each step needs at least one message. Add another before deleting this one.",
};
/** Runs one change to the messages, for the owner only. */
async function change(rpc: string, values: Record<string, unknown>, done: string): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const result = await db<string>(`rpc/${rpc}`, { p_staff: staff.user_id, ...values });
  return result === "ok" ? saved(done) : { error: refused[result] ?? "Could not save that." };
}
const idOf = (form: FormData) => { const id = Number(form.get("id")); return Number.isInteger(id) && id > 0 && id < 2 ** 31 ? id : null; };

export async function saveTemplate(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  const step = String(form.get("step"));
  const name = String(form.get("name") ?? "").replace(/\s+/g, " ").trim();
  const body = String(form.get("body") ?? "").replace(/\r\n?/g, "\n").trim();
  if (!steps.some(([key]) => key === step)) return { error: "Choose a step first." };
  if (!name || name.length > 40) return { error: "Give it a name of up to 40 letters." };
  if (!body || body.length > 1000) return { error: "Write a message of up to 1,000 characters." };
  const odd = unknownField(body);
  if (odd) return { error: `${odd} is not a detail I can fill in. Use the buttons under the message.` };
  return change("save_template", { p_id: idOf(form), p_step: step, p_name: name, p_body: body }, "Message saved.");
}

export async function chooseTemplate(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  return change("choose_template", { p_id: idOf(form) }, "Customers now get this one.");
}

export async function deleteTemplate(_previous: Saved, form: FormData): Promise<Saved> {
  if ((await requireStaff()).role !== "owner") return { error: "Only the owner can change this." };
  return change("delete_template", { p_id: idOf(form) }, "Message deleted.");
}

export async function setActive(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const id = String(form.get("staff"));
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "That person was not found." };
  const done = await db<boolean | null>("rpc/set_staff_active", { p_by: staff.user_id, p_staff: id, p_active: form.get("active") === "yes" });
  return done ? saved("Done.") : { error: "An owner cannot be locked out here." };
}

/** Sets which shops a staff member works at. The database records the change. */
export async function setShops(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const id = String(form.get("staff"));
  if (!/^[0-9a-f-]{36}$/.test(id)) return { error: "That person was not found." };
  const shops = form.getAll("shop").map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 32768);
  const done = await db<boolean>("rpc/set_staff_shops", { p_by: staff.user_id, p_staff: id, p_locations: shops });
  return done ? saved("Shops saved.") : { error: "Only staff can be given shops. Owners work at every shop." };
}

const whole = (form: FormData, name: string) => { const n = Number(form.get(name)); return Number.isInteger(n) ? n : NaN; };

/** Booking rules for the whole business: hold, shortest and longest stay, how far ahead. */
export async function saveRules(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const result = await db<{ error?: string }>("rpc/save_settings", {
    p_staff: staff.user_id, p_hold: whole(form, "hold"), p_min_hours: whole(form, "min"), p_max_stay: whole(form, "stay"), p_advance: whole(form, "ahead"),
  });
  return result.error ? { error: "Use whole numbers: hold 5 to 60 minutes, shortest stay 1 to 24 hours, longest stay 1 to 30 days, 1 to 365 days ahead." } : saved("Booking rules saved.");
}

/** A holiday or a day with other hours, for the shop on screen. */
export async function saveDay(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const shop = await currentShop();
  if (Number(form.get("shop")) !== shop.id) return { error: "You are now viewing a different shop. Close Settings and open it again." };
  const day = String(form.get("day") ?? "");
  const closed = form.get("kind") !== "hours";
  const time = (name: string) => { const t = String(form.get(name) ?? ""); return /^([01]\d|2[0-3]):[0-5]\d$/.test(t) ? t : null; };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "Choose a date." };
  const result = await db<{ error?: string }>("rpc/save_day", {
    p_staff: staff.user_id, p_location: shop.id, p_day: day, p_closed: closed,
    p_opens: closed ? null : time("opens"), p_closes: closed ? null : time("closes"), p_note: String(form.get("note") ?? "").trim().slice(0, 80),
  });
  if (result.error === "day") return { error: "Choose today or a later date." };
  if (result.error) return { error: "Choose an opening time before the closing time." };
  return saved("Day saved.");
}

export async function removeDay(_previous: Saved, form: FormData): Promise<Saved> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change this." };
  const day = String(form.get("day") ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { error: "That day was not found." };
  await db("rpc/remove_day", { p_staff: staff.user_id, p_location: (await currentShop()).id, p_day: day });
  return saved("Back to normal hours.");
}
