// Server only. Every staff page and action must start with requireStaff().
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, env } from "./server";
import { makeSession, readSession, SESSION_SECONDS } from "./session";

const COOKIE = "staff";
/** role is what this screen allows; owner is who the person really is (an owner can look as staff). */
export type Staff = { user_id: string; name: string; role: "staff" | "owner"; owner: boolean };
export const VIEW = "view";

// the staff table is checked on every request, so removing a row locks that person out at once
const findStaff = async (userId: string) =>
  (await db<(Staff & { signed_out_at: string | null })[]>(`staff?user_id=eq.${userId}&active=is.true&select=user_id,name,role,signed_out_at`))[0];

/** The login behind this email and password, or null. */
async function checkLogin(email: string, password: string): Promise<string | null> {
  const res = await fetch(`${env("SUPABASE_URL")}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: env("SUPABASE_SECRET_KEY"), "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  return res.ok ? ((await res.json()).user?.id ?? null) : null;
}

export async function signIn(email: string, password: string): Promise<boolean> {
  const userId = await checkLogin(email, password);
  if (!userId || !(await findStaff(userId))) return false; // an account alone is not enough
  await startSession(userId);
  return true;
}

async function startSession(userId: string) {
  (await cookies()).set(COOKIE, makeSession(userId, env("LINK_SIGNING_KEY")), {
    httpOnly: true,
    secure: true,
    sameSite: "lax", // so a scanned ticket opens already signed in
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

/** Changes the signed-in person's own password. Every other device is signed out. */
export async function changePassword(staff: Staff, current: string, next: string): Promise<"ok" | "wrong" | "refused"> {
  const account = `${env("SUPABASE_URL")}/auth/v1/admin/users/${staff.user_id}`;
  const headers = { apikey: env("SUPABASE_SECRET_KEY"), "Content-Type": "application/json" };
  const found = await fetch(account, { headers, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  const email = found.ok ? (await found.json()).email : null;
  if (!email) return "refused";
  if ((await checkLogin(email, current)) !== staff.user_id) return "wrong";
  const changed = await fetch(account, { method: "PUT", headers, body: JSON.stringify({ password: next }), cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!changed.ok) return "refused";
  await endSessions(staff);
  await startSession(staff.user_id);
  return "ok";
}

export const endSessions = (staff: Staff) => db("rpc/end_sessions", { p_staff: staff.user_id, p_at: new Date().toISOString() });

export async function signOut() {
  (await cookies()).delete(COOKIE);
}

export async function requireStaff(): Promise<Staff> {
  const staff = await currentStaff();
  if (!staff) redirect("/staff/login");
  return staff;
}

/** The signed-in person, or null. For pages anyone may open; staff pages use requireStaff. */
export async function currentStaff(): Promise<Staff | null> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  const session = token ? readSession(token, env("LINK_SIGNING_KEY")) : null;
  const staff = session ? await findStaff(session.userId) : undefined;
  // session times are whole seconds, so the one started right after signing out everywhere still counts
  if (!staff || (staff.signed_out_at && session!.since < Math.floor(Date.parse(staff.signed_out_at) / 1000) * 1000)) return null;
  const owner = staff.role === "owner";
  // the view cookie can only take rights away: staff can never look as the owner
  const asStaff = owner && jar.get(VIEW)?.value === "staff";
  return { user_id: staff.user_id, name: staff.name, role: asStaff ? "staff" : staff.role, owner };
}
