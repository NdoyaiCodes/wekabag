"use server";

import { normalisePhone } from "@/lib/booking";
import { allow, db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";

export type Found = { phone?: string; error?: string; done?: string;
  bookings?: { code: string; customer_name: string; status: string; drop_at: string; total: number; locations: { name: string } | null }[];
  account?: boolean };

const owner = async () => {
  const staff = await requireStaff();
  return staff.role === "owner" ? staff : null;
};

/** A customer's record: their bookings and whether they have an account. Looked up by phone, never by name. */
export async function findCustomer(_: Found, form: FormData): Promise<Found> {
  if (!(await owner())) return { error: "Only the owner can do this." };
  if (!(await allow("customer-look", 30, "1 minute"))) return { error: "Too many searches. Wait a minute." };
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  if (!phone) return { error: "Type a phone number, like 0712 345 678." };
  const p = encodeURIComponent(phone);
  const [bookings, account] = await Promise.all([
    db<NonNullable<Found["bookings"]>>(`bookings?phone=eq.${p}&select=code,customer_name,status,drop_at,total,locations(name)&order=drop_at.desc&limit=50`),
    db<unknown[]>(`customers?phone=eq.${p}&select=id`),
  ]);
  return { phone, bookings, account: account.length > 0 };
}

const refused: Record<string, string> = {
  open: "They still have a booking that is open or bags with us. Wait until it ends.",
  refund: "They are owed a refund. Send it and mark it first.",
  phone: "That phone number isn't valid.",
};

/** Deletes the customer's name, phone, email, messages and account. Bookings stay, without them, for the accounts. */
export async function forget(_: Found, form: FormData): Promise<Found> {
  const staff = await owner();
  if (!staff) return { error: "Only the owner can do this." };
  const phone = normalisePhone(String(form.get("phone") ?? ""));
  if (!phone || form.get("sure") !== "yes") return { error: "Tick the box to confirm." };
  const r = await db<{ ok?: boolean; bookings?: number; error?: string }>("rpc/forget_customer", { p_staff: staff.user_id, p_phone: phone });
  if (!r.ok) return { phone, error: refused[r.error ?? ""] ?? "That didn't work. Try again." };
  return { done: `Deleted. ${r.bookings} booking${r.bookings === 1 ? "" : "s"} kept without their details.` };
}
