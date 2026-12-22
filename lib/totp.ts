// Six-digit codes from an authenticator app (RFC 6238), for owners' two-step sign-in. No outside library.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32(bytes: Buffer): string {
  let bits = 0, value = 0, out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += LETTERS[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  return bits ? out + LETTERS[(value << (5 - bits)) & 31] : out;
}

function unbase32(text: string): Buffer {
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const char of text.replace(/=+$/, "")) {
    const index = LETTERS.indexOf(char);
    if (index < 0) throw new Error("not base32");
    value = (value << 5) | index; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

/** A new secret for an authenticator app: 160 random bits. */
export const newSecret = () => base32(randomBytes(20));

export function codeAt(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hash = createHmac("sha1", unbase32(secret)).update(counter).digest();
  const offset = hash[19] & 15;
  return String((hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The 30-second step a typed code belongs to, allowing one step of clock drift either way, or null. */
export function matchStep(secret: string, code: string, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 30_000);
  for (const s of [step, step - 1, step + 1]) if (timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(code))) return s;
  return null;
}

/** What the authenticator app scans. */
export const appLink = (secret: string, account: string) =>
  `otpauth://totp/Wekabag:${encodeURIComponent(account)}?secret=${secret}&issuer=Wekabag&digits=6&period=30`;

// The secret is stored sealed with the app's own key, so a copy of the database alone can't make codes.
const keyOf = (key: string) => createHash("sha256").update(`two-step:${key}`).digest();

export function seal(text: string, key: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyOf(key), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(sealed: string, key: string): string | null {
  try {
    const [iv, tag, body] = sealed.split(".").map((part) => Buffer.from(part, "base64url"));
    const decipher = createDecipheriv("aes-256-gcm", keyOf(key), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
  } catch {
    return null; // tampered with, or sealed with another key
  }
}

/** Cookie holding a sealed secret while an owner sets up their app. */
export const TWO_STEP_PENDING = "two_step_pending";
