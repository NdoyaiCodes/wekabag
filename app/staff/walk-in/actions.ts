"use server";

import { cleanBags, messages, normalisePhone, shopTime } from "@/lib/booking";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";
import { currentShop } from "../data";

type Made = { error?: string; code?: string };

export async function walkIn(_previous: Made, form: FormData): Promise<Made> {
  await requireStaff();
  const name = String(form.get("name") ?? "").trim().slice(0, 100);
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  const pick = shopTime(String(form.get("pick") ?? ""));
  if (!name) return { error: messages.name };
  if (!phone) return { error: messages.phone };
  if (!pick) return { error: "Choose a pick-up time." };
  const bags = cleanBags(
    Object.fromEntries([...form.entries()].filter(([k]) => k.startsWith("bag-")).map(([k, v]) => [k.slice(4), v])),
  );

  const made = await db<{ id?: string; error?: string }>("rpc/hold_from", {
    p_source: "walk_in",
    p_location: (await currentShop()).id, p_drop: new Date().toISOString(), p_pick: pick, p_bags: bags,
    p_name: name, p_phone: phone, p_email: "", p_consent: form.get("consent") === "on",
  });
  if (!made.id) return { error: messages[made.error ?? ""] ?? messages.bad_request };
  const [booking] = await db<{ code: string }[]>(`bookings?id=eq.${made.id}&select=code`);
  return { code: booking.code }; // take payment and check in there, within 10 minutes
}
