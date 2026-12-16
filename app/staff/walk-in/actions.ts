"use server";

import { redirect } from "next/navigation";
import { cleanBags, messages, normalisePhone, shopTime } from "@/lib/booking";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { currentShop } from "../data";

export async function walkIn(_previous: string, form: FormData): Promise<string> {
  await requireStaff();
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const pick = shopTime(String(form.get("pick") ?? ""));
  if (!name) return messages.name;
  if (!phone) return messages.phone;
  if (!pick) return "Choose a pick-up time.";
  const bags = cleanBags(
    Object.fromEntries([...form.entries()].filter(([k]) => k.startsWith("bag-")).map(([k, v]) => [k.slice(4), v])),
  );

  const made = await db<{ id?: string; error?: string }>("rpc/create_hold", {
    p_location: (await currentShop()).id, p_drop: new Date().toISOString(), p_pick: pick, p_bags: bags,
    p_name: name, p_phone: phone, p_email: "", p_consent: false,
  });
  if (!made.id) return messages[made.error ?? ""] ?? messages.bad_request;
  const [booking] = await db<{ code: string }[]>(`bookings?id=eq.${made.id}&select=code`);
  redirect(`/staff/b/${booking.code}`); // take payment and check in there, within 10 minutes
}
