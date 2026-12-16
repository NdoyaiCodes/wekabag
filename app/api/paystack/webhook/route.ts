import { createHmac, timingSafeEqual } from "node:crypto";
import { settle } from "@/lib/payments";

/** Paystack's "a payment changed" notice. It must be signed, and even then it only tells us which payment to go and check. */
export async function POST(request: Request) {
  const key = process.env.PAYSTACK_SECRET_KEY;
  const body = await request.text();
  const given = Buffer.from(request.headers.get("x-paystack-signature") ?? "", "hex");
  const expected = createHmac("sha512", key ?? "").update(body).digest();
  if (!key || given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response(null, { status: 401 });
  try {
    await settle(String(JSON.parse(body)?.data?.reference ?? ""));
  } catch (error) {
    console.error("Payment notice failed", error instanceof Error ? error.message : "");
    return new Response(null, { status: 500 }); // Paystack tries again
  }
  return new Response(null, { status: 200 });
}
