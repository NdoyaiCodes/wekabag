// Server only. Pesapal test system: there is deliberately no live address here.
import "server-only";
import { outcomeOf, type PesapalStatus } from "./booking";
import { db, env } from "./server";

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
export async function startPayment(booking: Order, returnPath: string): Promise<string> {
  // SITE_URL is set on your Mac; Netlify provides URL by itself
  const site = process.env.SITE_URL ?? env("URL");
  const order = await pesapal<{ order_tracking_id?: string; redirect_url?: string }>("Transactions/SubmitOrderRequest", {
    id: `${booking.code}-${Date.now().toString(36)}`,
    currency: "KES",
    amount: booking.total,
    description: `Wekabag test booking ${booking.code}`,
    callback_url: site + returnPath,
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
  return order.redirect_url;
}

/** Asks Pesapal what really happened to one of our payments and saves it. Notices are never believed. */
export async function settle(ref: string): Promise<void> {
  if (!/^[0-9a-zA-Z-]{10,64}$/.test(ref)) return;
  const [payment] = await db<{ amount: number }[]>(`payments?provider_ref=eq.${ref}&select=amount`);
  if (!payment) return; // not one of ours
  const status = await pesapal<PesapalStatus>(`Transactions/GetTransactionStatus?orderTrackingId=${ref}`);
  const outcome = outcomeOf(status, payment.amount);
  if (!outcome) return;
  const method = /mpesa|m-pesa/i.test(status.payment_method ?? "") ? "mpesa" : "card";
  await db("rpc/record_payment", { p_ref: ref, p_outcome: outcome, p_method: method });
}
