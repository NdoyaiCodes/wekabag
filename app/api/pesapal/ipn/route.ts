import { settle } from "@/lib/payments";

/** Pesapal's "something happened" notice. It only tells us which payment to go and check. */
export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const ref = query.get("OrderTrackingId") ?? "";
  let status = 200;
  try {
    await settle(ref);
  } catch (error) {
    console.error("Payment notice failed", error instanceof Error ? error.message : "");
    status = 500; // Pesapal tries again
  }
  return Response.json({
    orderNotificationType: query.get("OrderNotificationType"),
    orderTrackingId: ref,
    orderMerchantReference: query.get("OrderMerchantReference"),
    status,
  });
}
