"use server";

import { revalidatePath } from "next/cache";
import { messages, shopTime } from "@/lib/booking";
import { db } from "@/lib/server";
import { requireStaff, worksAt } from "@/lib/staff";
import { currentShop } from "../../data";
import type { Changed } from "../../../more-time";

const problems: Record<string, string> = {
  not_payable: "This booking can't take a payment.",
  changed: "The amount has changed. Check the new figure.",
  reference: "Enter how the money was sent and its reference, 3 to 60 characters.",
  not_confirmed: "This booking can't be checked in.",
  unpaid: "Take the payment first.",
  tags: "Enter a tag number for every bag.",
  tag_taken: "That tag is already on another bag. Use a different one.",
  full: "A size is full right now. Put a bag on a bigger shelf, or ask the customer to wait.",
  shelf: "That shelf can't take this bag. Choose a bigger size from this shop.",
  cannot_change: "This booking can't be changed any more.",
  too_soon: "Give them 30 minutes after their drop-off time first.",
  not_stored: "These bags are not in storage.",
  count_more: "More bags arrived than were booked. Make a walk-in booking for the extra bags first, then check both in.",
  count_fewer: "Fewer bags arrived than were booked. Check in only when every bag is here, or ask the owner to change the booking.",
  count: "Count the bags the customer handed over and enter the number.",
  verify: "Say how you checked the customer: their ticket QR code, or their ID.",
  no_bags: "Tick at least one bag to hand over.",
  already_released: "One of those bags was already handed over or is missing. Refresh and check again.",
  override: "Only the owner can hand bags over without the usual check.",
  reason: "Write why, in at least 10 characters, for an owner override.",
  not_missing: "That bag is not marked missing.",
  note: "Write at least 3 characters.",
};

export async function counter(code: string, _previous: string, form: FormData): Promise<string> {
  const staff = await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code)) return "Unknown booking.";
  const [booking] = await db<{ id: string; location_id: number }[]>(`bookings?code=eq.${code}&select=id,location_id`);
  if (!booking) return "Unknown booking.";

  const who = { p_booking: booking.id, p_staff: staff.user_id };
  const step = form.get("step");
  if (step !== "refund" && booking.location_id !== (await currentShop()).id) return "This booking is for another shop. Switch to it first.";
  let result: { error?: string };
  if (step === "pay") {
    result = await db("rpc/take_payment", { ...who, p_amount: Math.trunc(Number(form.get("amount"))) || 0 });
  } else if (step === "in") {
    const tags = Object.fromEntries(
      [...form.entries()].filter(([name]) => /^tag-\d+$/.test(name)).map(([name, value]) => [name.slice(4), String(value)]),
    );
    // only whole numbers reach the database; it checks the shelf is bigger and in this shop
    const shelves = Object.fromEntries(
      [...form.entries()].filter(([name, value]) => /^shelf-\d+$/.test(name) && /^\d{1,5}$/.test(String(value))).map(([name, value]) => [name.slice(6), Number(value)]),
    );
    const count = String(form.get("count") ?? "");
    if (!/^\d{1,2}$/.test(count)) return problems.count;
    result = await db("rpc/check_in", { ...who, p_tags: tags, p_shelves: shelves, p_count: Number(count) });
    if (!result.error) {
      // condition notes go on after check-in, so they land in each bag's history
      const ids = new Set(Object.keys(tags));
      for (const [name, value] of form.entries()) {
        const note = String(value).trim();
        if (/^note-\d+$/.test(name) && ids.has(name.slice(5)) && note.length >= 3)
          await db("rpc/note_bag", { p_staff: staff.user_id, p_bag: Number(name.slice(5)), p_note: note.slice(0, 300) });
      }
    }
  } else if (step === "out") {
    // only whole numbers reach the database; it checks each bag is this booking's and still with us
    const bags = [...form.entries()].filter(([name, value]) => name === "bag" && /^\d{1,12}$/.test(String(value))).map(([, value]) => Number(value));
    const verified = String(form.get("verified") ?? "");
    result = await db("rpc/release_bags", { ...who, p_bags: bags, p_verified: verified, p_note: String(form.get("note") ?? "").slice(0, 300) });
  } else if (step === "missing" || step === "found") {
    const bag = String(form.get("bag") ?? "");
    if (!/^\d{1,12}$/.test(bag)) return "Choose a bag.";
    // the database checks the bag is at a shop this person works at
    const [own] = await db<{ id: number }[]>(`booking_bags?id=eq.${bag}&booking_id=eq.${booking.id}&select=id`);
    if (!own) return "That bag isn't on this booking.";
    result = step === "missing"
      ? await db("rpc/mark_bag_missing", { p_staff: staff.user_id, p_bag: Number(bag), p_note: String(form.get("note") ?? "").slice(0, 300) })
      : await db("rpc/mark_bag_found", { p_staff: staff.user_id, p_bag: Number(bag) });
  } else if (step === "cancel") {
    result = await db("rpc/cancel_booking", who);
  } else if (step === "away") {
    result = await db("rpc/mark_no_show", who);
  } else if (step === "back") {
    result = await db("rpc/undo_no_show", who);
  } else if (step === "refund") {
    if (staff.role !== "owner") return "Only the owner can mark a refund.";
    result = await db("rpc/mark_refunded", {
      ...who, p_amount: Math.trunc(Number(form.get("amount"))) || 0,
      p_method: String(form.get("method") ?? ""), p_reference: String(form.get("reference") ?? "").trim().slice(0, 60),
    });
  } else {
    return "Unknown action.";
  }
  revalidatePath(`/staff/b/${code}`);
  revalidatePath("/staff/incidents"); // a missing bag opens an incident
  revalidatePath("/staff"); // the dashboard shows the same booking in its side panel
  return result.error ? (problems[result.error] ?? "Something went wrong.") : "";
}

/** More time for the customer. Without `save` it only says what it would cost. */
export async function moreTime(code: string, pick: string, save: boolean): Promise<Changed> {
  const staff = await requireStaff();
  const to = shopTime(String(pick));
  if (!/^[0-9A-F]{8}$/.test(code) || !to) return { error: messages.time };
  const [booking] = await db<{ id: string; location_id: number }[]>(`bookings?code=eq.${code}&select=id,location_id`);
  if (!booking || !worksAt(staff, booking.location_id)) return { error: "Unknown booking." };
  const result = await db<Changed>("rpc/extend_booking", { p_booking: booking.id, p_pick: to, p_save: save === true, p_staff: staff.user_id });
  if (save && !result.error) revalidatePath("/staff", "layout");
  return result.error ? { error: messages[result.error] ?? messages.bad_request } : result;
}

/** Marks a late pick-up as read or not read, for everyone. */
export async function readLate(code: string, on: boolean): Promise<boolean> {
  await requireStaff();
  if (!/^[0-9A-F]{8}$/.test(code)) return false;
  const done = await db<boolean | null>("rpc/read_late", { p_code: code, p_on: on === true });
  revalidatePath("/staff", "layout");
  return !!done;
}
