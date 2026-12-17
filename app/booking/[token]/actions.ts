"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { messages, shopTime } from "@/lib/booking";
import { startPayment } from "@/lib/payments";
import { allow, db, readToken } from "@/lib/server";
import type { Changed } from "../../more-time";

type Mine = {
  id: string; code: string; phone: string; customer_name: string;
  status: string; hold_expires_at: string; link_version: number;
};

/** The booking this private link belongs to. Nothing else about it is taken from the browser. */
async function mine(token: string): Promise<Mine | null> {
  const link = readToken(String(token));
  if (!link) return null;
  const [booking] = await db<Mine[]>(`bookings?id=eq.${link.id}&select=id,code,phone,customer_name,status,hold_expires_at,link_version`);
  return booking?.link_version === link.version ? booking : null;
}

export async function pay(token: string, how: "online" | "location"): Promise<{ error: string }> {
  if (!(await allow("pay", 8, "10 minutes"))) return { error: "slow_down" };
  const booking = await mine(token);
  if (!booking) return { error: "bad_request" };
  if (booking.status === "held" && Date.parse(booking.hold_expires_at) <= Date.now()) return { error: "expired" };

  if (how === "location") {
    const result = await db<{ error?: string }>("rpc/confirm_at_location", { p_booking: booking.id });
    if (result.error) return { error: result.error };
    redirect(`/booking/${token}`);
  }

  const { owed } = await db<{ owed: number }>("rpc/booking_owed", { p_booking: booking.id });
  if (owed <= 0) return { error: "not_due" };
  let page: string;
  try {
    ({ page } = await startPayment({ ...booking, total: owed }, `/booking/${token}`));
  } catch (error) {
    console.error("Could not start payment", error instanceof Error ? error.message : "");
    return { error: "payment" };
  }
  redirect(page);
}

/** More time. Without `save` it only says what it would cost. */
export async function extend(token: string, pick: string, save: boolean): Promise<Changed> {
  const to = shopTime(String(pick));
  if (!to) return { error: messages.time };
  if (!(await allow("change", 40, "10 minutes"))) return { error: messages.slow_down };
  const booking = await mine(token);
  if (!booking) return { error: messages.bad_request };
  const result = await db<Changed>("rpc/extend_booking", { p_booking: booking.id, p_pick: to, p_save: save === true });
  if (save && !result.error) revalidatePath("/booking", "layout");
  return result.error ? { error: messages[result.error] ?? messages.bad_request } : result;
}

export async function cancel(token: string): Promise<{ error?: string }> {
  if (!(await allow("change", 40, "10 minutes"))) return { error: messages.slow_down };
  const booking = await mine(token);
  if (!booking) return { error: messages.bad_request };
  const result = await db<{ error?: string }>("rpc/cancel_booking", { p_booking: booking.id });
  revalidatePath("/booking", "layout");
  return result.error ? { error: messages[result.error] ?? messages.bad_request } : {};
}
