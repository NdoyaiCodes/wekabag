// Customer accounts: WhatsApp sign-in codes, optional passwords and a signed session cookie. Server only.
import { createHmac, randomInt, scrypt, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { db, env } from "./server";

const COOKIE = "wb_customer";
const DAYS = 30;
const mac = (text: string) => createHmac("sha256", env("LINK_SIGNING_KEY")).update(text).digest("base64url");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export type Customer = { id: string; phone: string | null; email: string | null; name: string | null; id_type: string | null; has_password: boolean };

/** A 6-digit code; only its signature, tied to the phone, is stored. */
export const newCode = () => String(randomInt(0, 1_000_000)).padStart(6, "0");
export const codeHash = (phone: string, code: string) => mac(`customer-code:${phone}:${code}`);

const run = promisify(scrypt) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt:${salt.toString("base64url")}:${(await run(password, salt, 32)).toString("base64url")}`;
}
export async function checkPassword(password: string, stored: string | null): Promise<boolean> {
  const [kind, salt, hash] = (stored ?? "").split(":");
  if (kind !== "scrypt" || !salt || !hash) return false;
  return same((await run(password, Buffer.from(salt, "base64url"), 32)).toString("base64url"), hash);
}

/** Signs this browser in. The version lets "sign out everywhere" and deleting the account end every session. */
export async function startSession(id: string, version: number) {
  const body = `${id}.${version}.${Math.floor(Date.now() / 1000) + DAYS * 86400}`;
  (await cookies()).set(COOKIE, `${body}.${mac(`customer-session:${body}`)}`, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DAYS * 86400,
  });
}
export const endSession = async () => (await cookies()).delete(COOKIE);

export async function currentCustomer(): Promise<Customer | null> {
  const [id, version, expires, signature, extra] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
  if (extra !== undefined || !/^[0-9a-f-]{36}$/.test(id ?? "") || !signature) return null;
  if (!same(mac(`customer-session:${id}.${version}.${expires}`), signature) || Number(expires) * 1000 < Date.now()) return null;
  const [row] = await db<(Omit<Customer, "has_password"> & { password_hash: string | null; session_version: number })[]>(
    `customers?id=eq.${id}&select=id,phone,email,name,id_type,password_hash,session_version`);
  if (!row || row.session_version !== Number(version)) return null;
  return { id: row.id, phone: row.phone, email: row.email, name: row.name, id_type: row.id_type, has_password: row.password_hash !== null };
}

/** Sends a sign-in code on WhatsApp. Demo rule, as for staff replies: only the approved test number gets a real message. */
export async function sendCode(phone: string, code: string): Promise<boolean> {
  if (phone.slice(1) !== process.env.WHATSAPP_TEST_TO?.replace(/\D/g, "")) {
    // on your Mac only, so codes can be tried without WhatsApp; never on the live site
    if (process.env.NODE_ENV === "development") console.log(`Sign-in code for ${phone.slice(0, 6)}…: ${code}`);
    return process.env.NODE_ENV === "development";
  }
  try {
    const res = await fetch(`https://graph.facebook.com/v27.0/${env("WHATSAPP_PHONE_NUMBER_ID")}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env("WHATSAPP_ACCESS_TOKEN")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: phone.slice(1), type: "text",
        text: { body: `${code} is your Wekabag sign-in code. It works once, for 10 minutes. Nobody from Wekabag will ask you for it.` } }),
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
