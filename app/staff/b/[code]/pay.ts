"use server";

import { revalidatePath } from "next/cache";
import { normalisePhone } from "@/lib/booking";
import { sendPrompt, promptsReady, settle, startPayment } from "@/lib/payments";
import { allow, db, linkToken } from "@/lib/server";
import { requireStaff, worksAt } from "@/lib/staff";

const problems: Record<string, string> = {
  not_payable: "This booking can't take a payment.",
  changed: "The amount has changed. Close this and open the booking again.",
  waiting: "A prompt is already on its way to this customer. Wait 3 minutes before sending another.",
  refused: "The prompt could not be sent. Check the number, or choose another way to pay.",
};
type Started = { error: string } | { ref: string; page?: string };

async function payable(code: string) {
  if (!/^[0-9A-F]{8}$/.test(code)) return null;
  const [booking] = await db<{ id: string; code: string; phone: string; customer_name: string; status: string; hold_expires_at: string; link_version: number; location_id: number }[]>(
    `bookings?code=eq.${code}&select=id,code,phone,customer_name,status,hold_expires_at,link_version,location_id`,
  );
  if (!booking || !worksAt(await requireStaff(), booking.location_id)) return null;
  const { owed } = await db<{ owed: number }>("rpc/booking_owed", { p_booking: booking.id }); // never the browser's figure
  const lapsed = booking.status === "held" && Date.parse(booking.hold_expires_at) <= Date.now();
  return owed > 0 && !lapsed ? { booking, owed } : null;
}

/** Sends an M-Pesa or Airtel Money prompt to the customer's phone. */
export async function prompt(code: string, method: "mpesa" | "airtel", typed: string): Promise<Started> {
  const staff = await requireStaff();
  if (method !== "mpesa" && method !== "airtel") return { error: problems.not_payable };
  if (!promptsReady()) return { error: "Phone prompts are not connected yet." };
  const phone = normalisePhone(String(typed));
  if (!phone || !/^\+254[17]\d{8}$/.test(phone)) return { error: "Enter a Kenyan mobile number, like 0712 345 678." };
  if (!(await allow("prompt", 20, "10 minutes"))) return { error: "Too many prompts. Wait a few minutes." };
  const due = await payable(String(code));
  if (!due) return { error: problems.not_payable };
  const sent = await sendPrompt(due.booking, staff.user_id, due.owed, phone, method);
  return "ref" in sent && sent.ref ? { ref: sent.ref } : { error: problems[sent.error ?? ""] ?? "Something went wrong." };
}

/** A card page the customer opens on their own phone, so card numbers never touch the shop's device. */
export async function cardPage(code: string): Promise<Started> {
  await requireStaff();
  if (!(await allow("prompt", 20, "10 minutes"))) return { error: "Too many tries. Wait a few minutes." };
  const due = await payable(String(code));
  if (!due) return { error: problems.not_payable };
  const { booking, owed } = due;
  try {
    return await startPayment({ ...booking, total: owed }, `/booking/${linkToken(booking.id, booking.link_version)}`);
  } catch (error) {
    console.error("Could not start card payment", error instanceof Error ? error.message : "");
    return { error: "The card page could not be opened. Try again." };
  }
}

/** Has this payment gone through yet? Asks the payment company, never the browser. */
export async function check(code: string, ref: string): Promise<string> {
  await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code) || !/^[0-9a-zA-Z-]{10,64}$/.test(ref)) return "failed";
  const read = async () =>
    (await db<{ status: string }[]>(`payments?provider_ref=eq.${ref}&select=status,bookings!inner(code)&bookings.code=eq.${code}`))[0]?.status;
  if ((await read()) === undefined) return "failed"; // not this booking's payment
  try {
    await settle(ref);
  } catch {
    return "pending"; // could not ask just now; the next check will
  }
  const status = (await read()) ?? "failed";
  if (status !== "pending") revalidatePath("/staff", "layout");
  return status;
}
