"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { allow, db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";

export type Added = { error?: string };

const problems: Record<string, string> = {
  words: "Fill in the name, city and street, and keep the directions under 400 letters.",
  place: "The map pin must be in Kenya. Copy the two numbers from the shop's pin on a map.",
  hours: "Closing time must be after opening time, and a day can't cap at more than 24 hours.",
  sizes: "Give every size a price from KSh 1 and a shelf count from 0 to 500, with at least one shelf in all.",
};
const text = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const time = (value: FormDataEntryValue | null) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)) ? String(value) : null);

/** A new shop as a draft: nobody can book it until the owner opens it. */
export async function addShop(_previous: Added, form: FormData): Promise<Added> {
  const staff = await requireStaff();
  if (staff.role !== "owner") return { error: "Only the owner can add a shop." };
  if (!(await allow("add_shop", 10, "1 hour"))) return { error: "Too many new shops at once. Try again later." };
  const opens = time(form.get("opens")), closes = time(form.get("closes"));
  if (!opens || !closes) return { error: problems.hours };
  const number = (key: string) => Math.trunc(Number(form.get(key)));
  const result = await db<{ id?: number; error?: string }>("rpc/add_shop", {
    p_staff: staff.user_id,
    p_city: text(form, "city", 40), p_name: text(form, "name", 60), p_address: text(form, "address", 120),
    p_landmark: text(form, "landmark", 80), p_directions: text(form, "directions", 400),
    p_lat: Number(form.get("lat")), p_lng: Number(form.get("lng")),
    p_opens: opens, p_closes: closes,
    p_closed: [1, 2, 3, 4, 5, 6, 7].filter((d) => form.get(`closed-${d}`) === "on"),
    p_day_hours: 24, // shortcut: no daily cap any more (D5); the column stays until nothing reads it
    p_sizes: ["Small", "Medium", "Large"].map((name) => ({ name, price: number(`price-${name}`), shelves: number(`shelves-${name}`) })),
  });
  if (result.error || !result.id) return { error: problems[result.error ?? ""] ?? "The shop could not be saved." };
  revalidatePath("/staff", "layout");
  redirect(`/staff/locations?added=${result.id}`);
}

/** Opens a draft for bookings, or closes a shop to new bookings. Past bookings always stay. */
export async function setShopStatus(id: number, status: "open" | "closed" | "inactive") {
  const staff = await requireStaff();
  if (staff.role !== "owner") return;
  if (!Number.isInteger(id) || !["open", "closed", "inactive"].includes(status)) return;
  await db("rpc/set_shop_status", { p_staff: staff.user_id, p_location: id, p_status: status });
  revalidatePath("/staff", "layout");
  revalidatePath("/book");
}
