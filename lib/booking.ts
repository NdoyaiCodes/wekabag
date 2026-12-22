// Pure input rules shared by the server actions and the tests.

/** "0712 345 678" or "+254712345678" to "+254712345678"; null if it cannot be a phone number. */
export function normalisePhone(input: string): string | null {
  let phone = input.replace(/[\s()-]/g, "");
  if (/^0\d{9}$/.test(phone)) phone = "+254" + phone.slice(1);
  if (/^254\d{9}$/.test(phone)) phone = "+" + phone;
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : null;
}

/** A datetime-local value is shop time (Nairobi has no daylight saving). */
export function shopTime(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + "+03:00"))
    ? value + "+03:00"
    : null;
}

export function cleanBags(bags: Record<string, unknown>): Record<string, number> {
  return Object.fromEntries(
    Object.entries(bags)
      .map(([id, n]) => [id, Number(n)] as const)
      .filter(([id, n]) => /^\d{1,4}$/.test(id) && Number.isInteger(n) && n > 0 && n <= 10),
  );
}

export type PesapalStatus = { status_code?: number; amount?: number; currency?: string; payment_method?: string };

/** What Pesapal's answer means for us. Money counts only if the amount and currency are exactly right. */
export function outcomeOf(status: PesapalStatus, expected: number): "paid" | "mismatch" | "failed" | "reversed" | null {
  if (status.status_code === 1) return status.amount === expected && status.currency === "KES" ? "paid" : "mismatch";
  if (status.status_code === 2) return "failed";
  if (status.status_code === 3) return "reversed";
  return null; // not paid yet
}

type Charge = { status?: string; amount?: number; currency?: string; domain?: string };

/** Paystack counts in cents. A live payment is never accepted: this is a demo. */
export function chargeOutcome(charge: Charge, expected: number): "paid" | "mismatch" | "failed" | "reversed" | null {
  if (charge.domain !== "test") return null;
  if (charge.status === "success") return charge.amount === expected * 100 && charge.currency === "KES" ? "paid" : "mismatch";
  if (charge.status === "failed") return "failed";
  if (charge.status === "reversed") return "reversed";
  return null; // waiting for the customer
}

/** Which terms a customer accepts; saved with each booking. Change it whenever the terms page changes. */
export const TERMS_VERSION = "draft-2026-12-22";

export const messages: Record<string, string> = {
  bags: "Choose between 1 and 10 bags.",
  past: "Drop-off time has passed. Pick a later time.",
  order: "Pick-up must be after drop-off.",
  too_far: "That's further ahead, or a longer stay, than we take. Check the dates.",
  too_short: "That's shorter than our shortest stay. Pick a later pick-up time.",
  closed: "Choose times when the shop is open.",
  full: "Not enough space for that time. Try fewer bags or another time.",
  too_many_holds: "That number already has bookings waiting for payment. Try again in 10 minutes.",
  expired: "Your hold has ended. Please book again.",
  too_many_unpaid: "That number already has two unpaid bookings. Pay online, or use another booking.",
  payment: "We couldn't reach the payment page. Please try again.",
  slow_down: "Too many tries. Wait a few minutes and try again.",
  name: "Enter your name.",
  phone: "Enter a phone number, for example 0712 345 678.",
  email: "Check the email address, or leave it empty.",
  terms: "Please accept the storage terms.",
  time: "Choose a drop-off and pick-up time.",
  cannot_change: "This booking can't be changed any more.",
  too_late: "Pick-up time has passed, so the late charge applies instead.",
  later: "Choose a time after the current pick-up.",
  started: "The drop-off time has passed. Please message the shop instead.",
  not_due: "There is nothing to pay right now.",
  bad_request: "Something went wrong. Please try again.",
};
