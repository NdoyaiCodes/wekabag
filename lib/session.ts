// Signed staff session: who, and until when. Changing any part breaks the signature.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_SECONDS = 8 * 3600; // one shift

const sign = (text: string, key: string) => createHmac("sha256", key).update(`staff-session:${text}`).digest("base64url");

export function makeSession(userId: string, key: string, now = Date.now()): string {
  const body = `${userId}.${Math.floor(now / 1000) + SESSION_SECONDS}`;
  return `${body}.${sign(body, key)}`;
}

export function readSession(token: string, key: string, now = Date.now()): { userId: string; since: number } | null {
  const [userId, expires, signature, extra] = token.split(".");
  if (extra !== undefined || !/^[0-9a-f-]{36}$/.test(userId ?? "") || !signature) return null;
  const expected = Buffer.from(sign(`${userId}.${expires}`, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  return Number(expires) * 1000 > now ? { userId, since: (Number(expires) - SESSION_SECONDS) * 1000 } : null;
}
