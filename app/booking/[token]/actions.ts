"use server";

import { redirect } from "next/navigation";
import { startPayment } from "@/lib/payments";
import { allow, db, readToken } from "@/lib/server";

type Held = {
  id: string; code: string; total: number; phone: string; customer_name: string;
  status: string; hold_expires_at: string; link_version: number;
};

export async function pay(token: string, how: "online" | "location"): Promise<{ error: string }> {
  const link = readToken(String(token));
  if (!link) return { error: "bad_request" };
  if (!(await allow("pay", 8, "10 minutes"))) return { error: "slow_down" };
  const [booking] = await db<Held[]>(
    `bookings?id=eq.${link.id}&select=id,code,total,phone,customer_name,status,hold_expires_at,link_version`,
  );
  if (!booking || booking.link_version !== link.version) return { error: "bad_request" };
  if (booking.status !== "held" || Date.parse(booking.hold_expires_at) <= Date.now()) return { error: "expired" };

  if (how === "location") {
    const result = await db<{ error?: string }>("rpc/confirm_at_location", { p_booking: booking.id });
    if (result.error) return { error: result.error };
    redirect(`/booking/${token}`);
  }

  let page: string;
  try {
    ({ page } = await startPayment(booking, `/booking/${token}`));
  } catch (error) {
    console.error("Could not start payment", error instanceof Error ? error.message : "");
    return { error: "payment" };
  }
  redirect(page);
}
