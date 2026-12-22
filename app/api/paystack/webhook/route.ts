import { settle } from "@/lib/payments";
import { signedBy } from "@/lib/signature";

/** Paystack's "a payment changed" notice. It must be signed, and even then it only tells us which payment to go and check. */
export async function POST(request: Request) {
  const body = await request.text();
  if (!signedBy(process.env.PAYSTACK_SECRET_KEY, body, request.headers.get("x-paystack-signature"), "sha512")) return new Response(null, { status: 401 });
  try {
    await settle(String(JSON.parse(body)?.data?.reference ?? ""));
  } catch (error) {
    console.error("Payment notice failed", error instanceof Error ? error.message : "");
    return new Response(null, { status: 500 }); // Paystack tries again
  }
  return new Response(null, { status: 200 });
}
