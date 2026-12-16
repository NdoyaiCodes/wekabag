// Server only: holds the secret key. Never import this from a "use client" file.
import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing setting: ${name}`);
  return value;
}

export async function db<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${env("SUPABASE_URL")}/rest/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: { apikey: env("SUPABASE_SECRET_KEY"), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  // the status and path are safe to log; the body may hold personal data
  if (!res.ok) throw new Error(`Database request failed: ${res.status} ${path.split("?")[0]}`);
  const text = await res.text(); // inserts answer with nothing
  return (text ? JSON.parse(text) : null) as T;
}

const hmac = (text: string) => createHmac("sha256", env("LINK_SIGNING_KEY")).update(text).digest("base64url");

/** Private link for a booking: cannot be guessed, and stops working if link_version changes. */
export const linkToken = (id: string, version: number) => `${id}.${version}.${hmac(`${id}.${version}`)}`;

export function readToken(token: string): { id: string; version: number } | null {
  const [id, version, signature] = token.split(".");
  if (!/^[0-9a-f-]{36}$/.test(id ?? "") || !/^\d{1,6}$/.test(version ?? "") || !signature) return null;
  const expected = Buffer.from(hmac(`${id}.${version}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return { id, version: Number(version) };
}

/** Limits tries per visitor. The address is stored only as a signature, never in the clear. */
export async function allow(action: string, max: number, window: string): Promise<boolean> {
  const h = await headers();
  const address = h.get("x-nf-client-connection-ip") ?? "local";
  return db<boolean>("rpc/allow_hit", { p_key: `${action}:${hmac(address)}`, p_max: max, p_window: window });
}

// SITE_URL is set on your Mac; Netlify provides URL by itself
export const siteUrl = () => process.env.SITE_URL ?? env("URL");
