// Server only. Every staff page and action must start with requireStaff().
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db, env } from "./server";
import { makeSession, readSession, SESSION_SECONDS } from "./session";
import { matchStep, unseal } from "./totp";

const COOKIE = "staff";
/** role is what this screen allows; owner is who the person really is (an owner can look as staff).
 * shops: the shops this person works at, or null for an owner, who works at every shop. */
export type Staff = { user_id: string; name: string; role: "staff" | "owner"; owner: boolean; shops: number[] | null; needsTwoStep: boolean };
export const VIEW = "view";
export const publicDemoAccess = process.env.CONTEXT === "deploy-preview" && process.env.SKIP_STAFF_AUTH === "1";
const HALF = "staff_half"; // password checked, code not yet
const HALF_MS = 5 * 60_000;
const halfKey = () => `${env("LINK_SIGNING_KEY")}:half`; // a half sign-in can never pass as a session

// the staff table is checked on every request, so removing a row locks that person out at once
const findStaff = async (userId: string) =>
  (await db<(Staff & { signed_out_at: string | null; totp_secret: string | null; staff_locations: { location_id: number }[] })[]>(
    `staff?user_id=eq.${userId}&active=is.true&select=user_id,name,role,signed_out_at,totp_secret,staff_locations(location_id)`,
  ))[0];

async function previewOwner(): Promise<Staff> {
  const owner = (await db<{ user_id: string }[]>(
    "staff?role=eq.owner&active=is.true&select=user_id&order=user_id&limit=1",
  ))[0];
  if (!owner) throw new Error("Deploy preview needs an active owner in its demo database.");
  return { user_id: owner.user_id, name: "Preview demo", role: "owner", owner: true, shops: null, needsTwoStep: false };
}

/** Whether this person works at that shop. The database checks again on every action. */
export const worksAt = (staff: Staff, location: number) => staff.shops === null || staff.shops.includes(location);
/** A database filter that keeps only this person's shops, for lists that look across shops. */
export const ownShops = (staff: Staff) => (staff.shops === null ? "" : `&location_id=in.(${staff.shops.join(",") || "-1"})`);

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

// Two-step can be skipped locally for development, or in the public demo preview where all staff auth is disabled.
const twoStepOff = publicDemoAccess || (process.env.NODE_ENV === "development" && process.env.SKIP_TWO_STEP === "1");

/** "in" when signed in, "code" when a two-step code is needed next, null when the email and password don't match staff. */
export async function signIn(email: string, password: string): Promise<"in" | "code" | null> {
  const userId = await checkLogin(email, password);
  const staff = userId ? await findStaff(userId) : undefined;
  if (!staff) return null; // an account alone is not enough
  if (staff.totp_secret && !twoStepOff) {
    (await cookies()).set(HALF, makeSession(staff.user_id, halfKey()), { httpOnly: true, secure: true, sameSite: "strict", path: "/staff", maxAge: HALF_MS / 1000 });
    return "code";
  }
  await startSession(staff.user_id);
  return "in";
}

/** The second step: a code from the owner's authenticator app, within 5 minutes of the password. */
export async function confirmCode(code: string): Promise<boolean> {
  const jar = await cookies();
  const token = jar.get(HALF)?.value;
  const half = token ? readSession(token, halfKey()) : null;
  if (!half || Date.now() - half.since > HALF_MS) return false;
  // per person as well as per address, so guessing from many addresses still stops
  if (!(await db<boolean>("rpc/allow_hit", { p_key: `two_step:${half.userId}`, p_max: 10, p_window: "1 hour" }))) return false;
  const staff = await findStaff(half.userId);
  const secret = staff?.totp_secret ? unseal(staff.totp_secret, env("LINK_SIGNING_KEY")) : null;
  const step = secret ? matchStep(secret, code) : null;
  if (step === null || !(await db<boolean>("rpc/use_totp_step", { p_staff: half.userId, p_step: step }))) return false;
  jar.delete(HALF);
  await startSession(half.userId);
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
  if (staff.needsTwoStep) redirect("/staff/two-step"); // owners turn on two-step sign-in before anything else
  return staff;
}

/** The signed-in person, or null. For pages anyone may open; staff pages use requireStaff. Looked up once per request. */
export const currentStaff = cache(async (): Promise<Staff | null> => {
  const jar = await cookies();
  if (publicDemoAccess) {
    const owner = await previewOwner();
    return jar.get(VIEW)?.value === "staff" ? { ...owner, role: "staff" } : owner;
  }
  const token = jar.get(COOKIE)?.value;
  const session = token ? readSession(token, env("LINK_SIGNING_KEY")) : null;
  const staff = session ? await findStaff(session.userId) : undefined;
  // session times are whole seconds, so the one started right after signing out everywhere still counts
  if (!staff || (staff.signed_out_at && session!.since < Math.floor(Date.parse(staff.signed_out_at) / 1000) * 1000)) return null;
  const owner = staff.role === "owner";
  // the view cookie can only take rights away: staff can never look as the owner
  const asStaff = owner && jar.get(VIEW)?.value === "staff";
  return { user_id: staff.user_id, name: staff.name, role: asStaff ? "staff" : staff.role, owner,
    shops: owner ? null : staff.staff_locations.map((l) => l.location_id), needsTwoStep: owner && !staff.totp_secret && !twoStepOff };
});
