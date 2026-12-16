"use server";

import { requireStaff } from "@/lib/staff";
import { dayAndTime } from "@/lib/stats";
import { search } from "./data";

export type Match = { code: string; name: string; detail: string };

// an action, not a link, so customer names and numbers stay out of web addresses and logs
export async function find(query: string): Promise<Match[]> {
  await requireStaff();
  return (await search(String(query), 5)).map((b) => ({
    code: b.code,
    name: b.customer_name,
    detail: `${b.locations?.name} · ${b.code} · ${b.status.replace("_", " ")} · ${dayAndTime(b.drop_at)}`,
  }));
}
