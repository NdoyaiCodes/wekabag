"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cleanBags, normalisePhone, shopTime, TERMS_VERSION } from "@/lib/booking";
import { allow, db, linkToken } from "@/lib/server";

export type Quote = { error: string | null; hours?: number; charged?: number; total?: number; left?: Record<string, number> }; // left: shelves free for each size id over those hours
export type Request = { shop: number; drop: string; pick: string; bags: Record<string, number> };

const shopOf = (id: unknown) => (Number.isInteger(id) && (id as number) > 0 && (id as number) < 1000 ? id : 0); // 0 is no shop, so the database refuses it

export async function getQuote({ shop, drop, pick, bags }: Request): Promise<Quote> {
  const from = shopTime(String(drop));
  const to = shopTime(String(pick));
  if (!from || !to) return { error: "time" };
  if (!(await allow("quote", 60, "1 minute"))) return { error: "slow_down" };
  return db<Quote>("rpc/quote", { p_location: shopOf(shop), p_drop: from, p_pick: to, p_bags: cleanBags(bags ?? {}) });
}

export type HoldInput = Request & { name: string; phone: string; email: string; terms: boolean; consent: boolean; pay?: "online" | "location"; key?: string };

export async function createHold(input: HoldInput): Promise<{ error: string }> {
  const from = shopTime(String(input.drop));
  const to = shopTime(String(input.pick));
  const name = String(input.name).trim().slice(0, 100);
  const phone = normalisePhone(String(input.phone));
  const email = String(input.email).trim();
  if (!from || !to) return { error: "time" };
  if (!name) return { error: "name" };
  if (!phone) return { error: "phone" };
  if (email && !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: "email" };
  if (input.terms !== true) return { error: "terms" };
  if (!(await allow("hold", 6, "10 minutes"))) return { error: "slow_down" };

  const result = await db<{ id?: string; error?: string }>("rpc/hold_from", {
    p_source: /Mobi|Android/i.test((await headers()).get("user-agent") ?? "") ? "mobile" : "web",
    p_location: shopOf(input.shop),
    p_drop: from,
    p_pick: to,
    p_bags: cleanBags(input.bags ?? {}),
    p_name: name,
    p_phone: phone,
    p_email: email.slice(0, 254),
    p_consent: input.consent === true,
    // the same form sent twice (a double tap, a retry on a slow line) finds the first booking
    p_key: /^[0-9a-f-]{36}$/.test(String(input.key)) ? input.key : null,
    p_terms: TERMS_VERSION,
  });
  if (!result.id) return { error: result.error ?? "bad_request" };
  // paying in cash at the shop confirms the booking now; paying online happens on the ticket page
  if (input.pay === "location") await db("rpc/confirm_at_location", { p_booking: result.id }).catch(() => null);
  redirect(`/booking/${linkToken(result.id, 1)}`);
}
