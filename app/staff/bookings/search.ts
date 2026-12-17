"use server";

import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/staff";
import type { Booking } from "@/lib/stats";
import { search } from "../data";

// an action, not a link, so customer names and numbers stay out of web addresses and logs
export async function lookUp(_previous: Booking[] | null, form: FormData): Promise<Booking[]> {
  await requireStaff();
  const q = String(form.get("q") ?? "").trim();
  if (/^[0-9a-f]{8}$/i.test(q)) redirect(`/staff/b/${q.toUpperCase()}`);
  return search(q);
}
