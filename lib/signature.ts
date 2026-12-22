import { createHmac, timingSafeEqual } from "node:crypto";

/** True only if `given` (hex, any "sha256=" prefix removed) is the HMAC of `body` with `secret`. No secret, no pass. */
export function signedBy(secret: string | undefined, body: string, given: string | null, algorithm: "sha256" | "sha512"): boolean {
  if (!secret) return false;
  const sent = Buffer.from((given ?? "").replace(/^sha256=/, ""), "hex");
  const expected = createHmac(algorithm, secret).update(body).digest();
  return sent.length === expected.length && timingSafeEqual(sent, expected);
}
