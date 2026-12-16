// Server only. Pesapal test system: there is deliberately no live address here.
import "server-only";
import { randomBytes } from "node:crypto";
import { chargeOutcome, outcomeOf, type PesapalStatus } from "./booking";
import { db, env, siteUrl } from "./server";

const PESAPAL = "https://cybqa.pesapal.com";

// shortcut: signs in on every call; cache the token if payment traffic ever matters
async function pesapal<T>(path: string, body?: unknown): Promise<T> {
  const send = async (url: string, data?: unknown, token?: string) => {
    const res = await fetch(`${PESAPAL}/pesapalv3/api/${url}`, {
      method: data ? "POST" : "GET",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
      body: data ? JSON.stringify(data) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Pesapal request failed: ${res.status} ${url.split("?")[0]}`);
    return res.json();
  };
  const { token } = await send("Auth/RequestToken", {
    consumer_key: env("PESAPAL_CONSUMER_KEY"),
    consumer_secret: env("PESAPAL_CONSUMER_SECRET"),
  });
  if (!token) throw new Error("Pesapal sign-in failed");
  return send(path, body, token);
}

type Order = { id: string; code: string; total: number; phone: string; customer_name: string };

/** Creates the order at Pesapal and returns the address of its payment page. */
export async function startPayment(booking: Order, returnPath: string): Promise<{ page: string; ref: string }> {
  const order = await pesapal<{ order_tracking_id?: string; redirect_url?: string }>("Transactions/SubmitOrderRequest", {
    id: `${booking.code}-${Date.now().toString(36)}`,
    currency: "KES",
    amount: booking.total,
    description: `Wekabag test booking ${booking.code}`,
    callback_url: siteUrl() + returnPath,
    notification_id: env("PESAPAL_IPN_ID"),
    billing_address: { phone_number: booking.phone, first_name: booking.customer_name },
  });
  if (!order.order_tracking_id || !order.redirect_url?.startsWith(`${PESAPAL}/`)) throw new Error("Pesapal refused the order");
  await db("payments", {
    booking_id: booking.id,
    amount: booking.total,
    method: "online",
    status: "pending",
    provider_ref: order.order_tracking_id,
  });
  return { page: order.redirect_url, ref: order.order_tracking_id };
}

// Paystack sends M-Pesa and Airtel prompts straight to a phone. Only its test keys are accepted here.
const paystackKey = () => (process.env.PAYSTACK_SECRET_KEY?.startsWith("sk_test_") ? process.env.PAYSTACK_SECRET_KEY : null);
export const promptsReady = () => paystackKey() !== null;

async function paystack<T>(path: string, body?: unknown): Promise<{ ok: boolean; data?: T }> {
  const res = await fetch(`https://api.paystack.co/${path}`, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${paystackKey()}` },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const answer = await res.json();
  return { ok: res.ok && answer.status === true, data: answer.data };
}

/** Puts a payment prompt on a phone. The database decides whether this booking may be charged this amount now. */
export async function sendPrompt(booking: { id: string; code: string }, staff: string, owed: number, phone: string, method: "mpesa" | "airtel") {
  const ref = `WB-${booking.code}-${randomBytes(8).toString("hex")}`;
  const started = await db<{ error?: string }>("rpc/start_prompt", {
    p_booking: booking.id, p_staff: staff, p_amount: owed, p_method: method, p_ref: ref,
  });
  if (started.error) return { error: started.error };
  try {
    const { ok } = await paystack("charge", {
      email: `${booking.code.toLowerCase()}@example.com`, // required by Paystack; customers are not asked for one
      amount: owed * 100, currency: "KES", reference: ref,
      mobile_money: { phone, provider: method === "mpesa" ? "mpesa" : "atl" },
    });
    if (!ok) {
      await db("rpc/record_payment", { p_ref: ref, p_outcome: "failed", p_method: method });
      return { error: "refused" };
    }
  } catch {
    // no answer: the prompt may still have gone out, so keep waiting for the result
    console.error("Paystack did not answer");
  }
  return { ref };
}

/** Asks Pesapal or Paystack what really happened to one of our payments and saves it. Notices are never believed. */
export async function settle(ref: string): Promise<void> {
  if (!/^[0-9a-zA-Z-]{10,64}$/.test(ref)) return;
  const [payment] = await db<{ amount: number }[]>(`payments?provider_ref=eq.${ref}&select=amount`);
  if (!payment) return; // not one of ours
  if (ref.startsWith("WB-")) {
    if (!promptsReady()) return;
    const { ok, data } = await paystack<Parameters<typeof chargeOutcome>[0]>(`transaction/verify/${ref}`);
    const result = ok && data ? chargeOutcome(data, payment.amount) : null;
    if (result) await db("rpc/record_payment", { p_ref: ref, p_outcome: result, p_method: "" }); // keeps the method it was sent with
    return;
  }
  const status = await pesapal<PesapalStatus>(`Transactions/GetTransactionStatus?orderTrackingId=${ref}`);
  const outcome = outcomeOf(status, payment.amount);
  if (!outcome) return;
  const method = /mpesa|m-pesa/i.test(status.payment_method ?? "") ? "mpesa" : "card";
  await db("rpc/record_payment", { p_ref: ref, p_outcome: outcome, p_method: method });
}
