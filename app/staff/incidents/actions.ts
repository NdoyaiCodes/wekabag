"use server";

import { revalidatePath } from "next/cache";
import { shopTime } from "@/lib/booking";
import { savePhoto } from "@/lib/photos";
import { db } from "@/lib/server";
import { requireStaff, worksAt } from "@/lib/staff";
import { currentShop } from "../data";

export type Sent = { error?: string; done?: boolean };
const categories = ["damage", "missing", "wrong_bag", "dispute", "late", "payment", "capacity", "safety", "other"];
const severities = ["low", "medium", "high", "critical"];
const statuses = ["open", "under_review", "awaiting_customer", "resolved", "closed"];

export async function report(_previous: Sent, form: FormData): Promise<Sent> {
  const staff = await requireStaff();
  const shop = await currentShop();
  const category = String(form.get("category"));
  const severity = String(form.get("severity"));
  const description = String(form.get("description") ?? "").trim();
  const observed = shopTime(String(form.get("observed") ?? ""));
  if (!categories.includes(category) || !severities.includes(severity)) return { error: "Choose what happened and how serious it is." };
  if (description.length < 10 || description.length > 2000) return { error: "Describe what happened in at least 10 characters." };
  if (!observed) return { error: "Enter when it happened." };
  const photos = form.getAll("photo").filter((f): f is File => f instanceof File && f.size > 0);
  if (photos.length > 3) return { error: "Add at most 3 photos." };

  let booking: string | null = null;
  let bag: number | null = null;
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (code) {
    if (!/^[0-9A-F]{8}$/.test(code)) return { error: "That booking code isn't right." };
    const [found] = await db<{ id: string; location_id: number }[]>(`bookings?code=eq.${code}&select=id,location_id`);
    if (!found || found.location_id !== shop.id || !worksAt(staff, found.location_id)) return { error: "No booking with that code at this shop." };
    booking = found.id;
    const picked = String(form.get("bag") ?? "");
    if (/^\d{1,12}$/.test(picked)) bag = Number(picked);
  }
  const made = await db<{ id?: number; error?: string }>("rpc/report_incident", {
    p_staff: staff.user_id, p_location: shop.id, p_booking: booking, p_bag: bag, p_category: category, p_severity: severity,
    p_observed: observed, p_description: description, p_action: String(form.get("action") ?? "").slice(0, 1000),
  });
  if (!made.id) return { error: made.error === "observed" ? "That time is too far back or in the future." : "That bag isn't part of this booking." };
  let refused = 0;
  for (const photo of photos) {
    const saved = await savePhoto(made.id, new Uint8Array(await photo.arrayBuffer()));
    if (!saved) { refused++; continue; }
    await db("rpc/add_incident_photo", { p_staff: staff.user_id, p_incident: made.id, p_path: saved.path, p_mime: saved.mime });
  }
  revalidatePath("/staff/incidents");
  return refused ? { done: true, error: `Saved, but ${refused} photo${refused > 1 ? "s were" : " was"} not a JPEG, PNG or WebP picture under 1 MB.` } : { done: true };
}

/** Owners only: status, who is handling it, and what was done. */
export async function manage(id: number, _previous: Sent, form: FormData): Promise<Sent> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can change an incident." };
  const status = String(form.get("status"));
  if (!statuses.includes(status) || !Number.isSafeInteger(id)) return { error: "Choose a status." };
  const result = await db<{ ok?: boolean; error?: string }>("rpc/update_incident", {
    p_staff: staff.user_id, p_incident: id, p_status: status, p_owner: form.get("mine") ? staff.user_id : null,
    p_resolution: String(form.get("resolution") ?? "").slice(0, 2000),
  });
  if (!result.ok) return { error: result.error === "resolution" ? "Write what was done before resolving or closing." : result.error === "closed" ? "A closed incident can't change." : "Something went wrong." };
  revalidatePath("/staff/incidents");
  return { done: true };
}
