import { cookies } from "next/headers";
import { isProvider, pending, ready, startUrl } from "@/lib/oauth";
import { allow, siteUrl } from "@/lib/server";

export async function GET(_request: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  if (!isProvider(provider) || !ready(provider)) return Response.redirect(`${siteUrl()}/account?error=unavailable`, 303);
  if (!(await allow("oauth", 20, "15 minutes"))) return Response.redirect(`${siteUrl()}/account?error=slow_down`, 303);
  const { cookie, value } = pending(provider);
  // Apple posts back from its own site, so for Apple the cookie has to travel on that cross-site post
  (await cookies()).set("wb_oauth", cookie, {
    httpOnly: true, secure: true, sameSite: provider === "apple" ? "none" : "lax", path: `/auth/${provider}/callback`, maxAge: 600,
  });
  return Response.redirect(startUrl(provider, value, `${siteUrl()}/auth/${provider}/callback`), 303);
}
