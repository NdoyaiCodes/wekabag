import { cookies } from "next/headers";
import { startSession } from "@/lib/customer";
import { finish, isProvider, readPending, ready } from "@/lib/oauth";
import { db, siteUrl } from "@/lib/server";

/** Google comes back with a GET, Apple with a form POST. Both carry the one-time code and the state. */
async function handle(provider: string, fields: URLSearchParams | FormData) {
  const back = (error?: string) => Response.redirect(`${siteUrl()}/account${error ? `?error=${error}` : ""}`, 303);
  if (!isProvider(provider) || !ready(provider)) return back("unavailable");
  const jar = await cookies();
  const value = readPending(jar.get("wb_oauth")?.value);
  jar.delete({ name: "wb_oauth", path: `/auth/${provider}/callback` });
  const code = String(fields.get("code") ?? "");
  // the state ties this return trip to the start in this same browser, so nobody can slip in their own sign-in
  if (!value || value.p !== provider || fields.get("state") !== value.state || !code) return back("signin");
  const claims = await finish(provider, code, value, `${siteUrl()}/auth/${provider}/callback`).catch(() => null);
  if (!claims) return back("signin");
  const me = await db<{ id: string; version: number }>("rpc/oauth_customer", { p_provider: provider, p_subject: claims.sub, p_email: claims.email ?? "" });
  await startSession(me.id, me.version);
  return back();
}

export async function GET(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  return handle((await params).provider, new URL(request.url).searchParams);
}
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }) {
  return handle((await params).provider, await request.formData());
}
