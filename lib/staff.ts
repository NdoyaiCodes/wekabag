// Server only. Every staff page and action must start with requireStaff().
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, env } from "./server";
import { makeSession, readSession, SESSION_SECONDS } from "./session";

const COOKIE = "staff";
export type Staff = { user_id: string; name: string; role: "staff" | "owner" };

// the staff table is checked on every request, so removing a row locks that person out at once
const findStaff = async (userId: string) =>
  (await db<Staff[]>(`staff?user_id=eq.${userId}&select=user_id,name,role`))[0];

export async function signIn(email: string, password: string): Promise<boolean> {
  const res = await fetch(`${env("SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env("SUPABASE_SECRET_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) return false;
  const userId: string | undefined = (await res.json()).user?.id;
  if (!userId || !(await findStaff(userId))) return false; // an account alone is not enough
  (await cookies()).set(COOKIE, makeSession(userId, env("LINK_SIGNING_KEY")), {
    httpOnly: true,
    secure: true,
    sameSite: "lax", // so a scanned ticket opens already signed in
    path: "/",
    maxAge: SESSION_SECONDS,
  });
  return true;
}

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export async function requireStaff(): Promise<Staff> {
  const token = (await cookies()).get(COOKIE)?.value;
  const userId = token ? readSession(token, env("LINK_SIGNING_KEY")) : null;
  const staff = userId ? await findStaff(userId) : undefined;
  if (!staff) redirect("/staff/login");
  return staff;
}
