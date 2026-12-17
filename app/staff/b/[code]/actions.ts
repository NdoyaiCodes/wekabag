"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/server";
import { requireStaff } from "@/lib/staff";

const problems: Record<string, string> = {
  not_payable: "This booking can't take a payment.",
  changed: "The amount has changed. Check the new figure.",
  not_confirmed: "This booking can't be checked in.",
  unpaid: "Take the payment first.",
  tags: "Enter a tag number for every bag.",
  tag_taken: "That tag is already on another bag. Use a different one.",
  full: "There is no space for these bags right now.",
  not_stored: "These bags are not in storage.",
};

export async function counter(code: string, _previous: string, form: FormData): Promise<string> {
  const staff = await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code)) return "Unknown booking.";
  const [booking] = await db<{ id: string }[]>(`bookings?code=eq.${code}&select=id`);
  if (!booking) return "Unknown booking.";

  const who = { p_booking: booking.id, p_staff: staff.user_id };
  const step = form.get("step");
  let result: { error?: string };
  if (step === "pay") {
    result = await db("rpc/take_payment", { ...who, p_amount: Math.trunc(Number(form.get("amount"))) || 0 });
  } else if (step === "in") {
    const tags = Object.fromEntries(
      [...form.entries()].filter(([name]) => /^tag-\d+$/.test(name)).map(([name, value]) => [name.slice(4), String(value)]),
    );
    result = await db("rpc/check_in", { ...who, p_tags: tags });
  } else if (step === "out") {
    result = await db("rpc/check_out", who);
  } else {
    return "Unknown action.";
  }
  revalidatePath(`/staff/b/${code}`);
  revalidatePath("/staff"); // the dashboard shows the same booking in its side panel
  return result.error ? (problems[result.error] ?? "Something went wrong.") : "";
}
