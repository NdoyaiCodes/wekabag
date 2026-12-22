// "Continue with Google" and "Continue with Apple" for customers, without a library.
// The id token comes straight from the provider's token endpoint over HTTPS, so its claims are checked
// (issuer, audience, expiry, nonce) without fetching signing keys, as OpenID Connect allows for that case.
import { createHash, createHmac, createPrivateKey, randomBytes, sign, timingSafeEqual } from "node:crypto";

export type Provider = "google" | "apple";

const providers = {
  google: {
    auth: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    issuers: ["https://accounts.google.com", "accounts.google.com"],
    client: () => process.env.GOOGLE_CLIENT_ID,
  },
  apple: {
    auth: "https://appleid.apple.com/auth/authorize",
    token: "https://appleid.apple.com/auth/token",
    issuers: ["https://appleid.apple.com"],
    client: () => process.env.APPLE_CLIENT_ID, // the Services ID
  },
} as const;

export const isProvider = (p: string): p is Provider => p === "google" || p === "apple";
export const ready = (p: Provider) =>
  p === "google"
    ? !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
    : !!(process.env.APPLE_CLIENT_ID && process.env.APPLE_TEAM_ID && process.env.APPLE_KEY_ID && process.env.APPLE_PRIVATE_KEY);

const b64 = (data: Buffer | string) => Buffer.from(data).toString("base64url");
const key = () => {
  if (!process.env.LINK_SIGNING_KEY) throw new Error("LINK_SIGNING_KEY is missing");
  return process.env.LINK_SIGNING_KEY;
};
const mac = (text: string) => createHmac("sha256", key()).update(`oauth:${text}`).digest("base64url");

type Pending = { p: Provider; state: string; nonce: string; verifier: string; exp: number };
/** What the start step remembers in a signed cookie for the return trip. */
export function pending(p: Provider, now = Date.now()): { cookie: string; value: Pending } {
  const value = { p, state: b64(randomBytes(24)), nonce: b64(randomBytes(24)), verifier: b64(randomBytes(32)), exp: now + 10 * 60_000 };
  const body = b64(JSON.stringify(value));
  return { cookie: `${body}.${mac(body)}`, value };
}
export function readPending(cookie: string | undefined, now = Date.now()): Pending | null {
  const [body, signature] = (cookie ?? "").split(".");
  if (!body || !signature) return null;
  const expected = Buffer.from(mac(body));
  if (expected.length !== Buffer.from(signature).length || !timingSafeEqual(expected, Buffer.from(signature))) return null;
  const value = JSON.parse(Buffer.from(body, "base64url").toString()) as Pending;
  return value.exp > now ? value : null;
}

export function startUrl(p: Provider, value: Pending, redirect: string): string {
  const q = new URLSearchParams({ client_id: providers[p].client()!, redirect_uri: redirect, response_type: "code", state: value.state, nonce: value.nonce });
  if (p === "google") {
    q.set("scope", "openid email");
    q.set("code_challenge", b64(createHash("sha256").update(value.verifier).digest()));
    q.set("code_challenge_method", "S256");
    q.set("prompt", "select_account");
  } else {
    q.set("scope", "email");
    q.set("response_mode", "form_post"); // Apple's rule when asking for the email
  }
  return `${providers[p].auth}?${q}`;
}

/** Apple wants a short-lived token signed with the business's Apple key in place of a fixed secret. */
export function appleSecret(now = Date.now(), env = process.env): string {
  const header = b64(JSON.stringify({ alg: "ES256", kid: env.APPLE_KEY_ID }));
  const iat = Math.floor(now / 1000);
  const body = b64(JSON.stringify({ iss: env.APPLE_TEAM_ID, iat, exp: iat + 300, aud: "https://appleid.apple.com", sub: env.APPLE_CLIENT_ID }));
  const signature = sign("sha256", Buffer.from(`${header}.${body}`), { key: createPrivateKey(String(env.APPLE_PRIVATE_KEY).replace(/\\n/g, "\n")), dsaEncoding: "ieee-p1363" });
  return `${header}.${body}.${b64(signature)}`;
}

export type Claims = { sub: string; email: string | null };
/** The checks that make an id token trustworthy here. Pure, so it is tested without a provider. */
export function checkClaims(token: string, p: Provider, nonce: string, client: string | undefined, now = Date.now()): Claims | null {
  try {
    const c = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
    const audience = Array.isArray(c.aud) ? c.aud : [c.aud];
    if (!(providers[p].issuers as readonly string[]).includes(c.iss) || !client || !audience.includes(client)) return null;
    if (typeof c.exp !== "number" || c.exp * 1000 < now || c.nonce !== nonce || typeof c.sub !== "string" || !c.sub) return null;
    const verified = c.email_verified === true || c.email_verified === "true";
    return { sub: c.sub, email: typeof c.email === "string" && verified ? c.email : null };
  } catch {
    return null;
  }
}

/** Swaps the one-time code for the person's id token, then checks it. */
export async function finish(p: Provider, code: string, value: Pending, redirect: string): Promise<Claims | null> {
  const form = new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirect, client_id: providers[p].client()! });
  if (p === "google") {
    form.set("client_secret", process.env.GOOGLE_CLIENT_SECRET!);
    form.set("code_verifier", value.verifier);
  } else form.set("client_secret", appleSecret());
  const res = await fetch(providers[p].token, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form, signal: AbortSignal.timeout(10_000) });
  if (!res.ok) {
    console.error(`${p} sign-in refused`, res.status);
    return null;
  }
  const { id_token } = await res.json();
  return typeof id_token === "string" ? checkClaims(id_token, p, value.nonce, providers[p].client()) : null;
}
