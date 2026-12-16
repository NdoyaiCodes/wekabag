import { settle } from "@/lib/payments";
import { db } from "@/lib/server";

/** Re-checks payments still waiting. Anyone may call it, so it runs at most once in 5 minutes. */
export async function POST() {
  if (!(await db<boolean>("rpc/allow_hit", { p_key: "recheck", p_max: 1, p_window: "5 minutes" }))) {
    return new Response(null, { status: 429 });
  }
  const since = new Date(Date.now() - 24 * 3600_000).toISOString();
  const waiting = await db<{ provider_ref: string }[]>(
    `payments?status=eq.pending&method=neq.location&provider_ref=not.is.null&created_at=gte.${since}&select=provider_ref&order=created_at.desc&limit=20`,
  );
  const results = await Promise.allSettled(waiting.map((p) => settle(p.provider_ref)));
  return Response.json({ checked: results.length, failed: results.filter((r) => r.status === "rejected").length });
}
