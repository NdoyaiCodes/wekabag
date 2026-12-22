import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, verify } from "node:crypto";

process.env.LINK_SIGNING_KEY = "test-key-for-oauth";
const { appleSecret, checkClaims, pending, readPending } = await import("./oauth.ts");

const token = (claims) => `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.y`;
const now = Date.parse("2026-12-22T12:00:00Z");
const good = { iss: "https://accounts.google.com", aud: "client-1", exp: now / 1000 + 300, nonce: "n1", sub: "g-123", email: "a@example.com", email_verified: true };

test("an id token counts only from the right issuer, for this app, unexpired, with our nonce", () => {
  assert.deepEqual(checkClaims(token(good), "google", "n1", "client-1", now), { sub: "g-123", email: "a@example.com" });
  assert.equal(checkClaims(token({ ...good, iss: "https://evil.example" }), "google", "n1", "client-1", now), null);
  assert.equal(checkClaims(token({ ...good, aud: "someone-else" }), "google", "n1", "client-1", now), null);
  assert.equal(checkClaims(token({ ...good, exp: now / 1000 - 1 }), "google", "n1", "client-1", now), null);
  assert.equal(checkClaims(token({ ...good, nonce: "other" }), "google", "n1", "client-1", now), null);
  assert.equal(checkClaims(token(good), "apple", "n1", "client-1", now), null); // a Google token is not an Apple one
  assert.equal(checkClaims(token(good), "google", "n1", undefined, now), null); // not set up: nothing passes
  assert.equal(checkClaims("garbage", "google", "n1", "client-1", now), null);
  assert.deepEqual(checkClaims(token({ ...good, email_verified: false }), "google", "n1", "client-1", now), { sub: "g-123", email: null });
});

test("the return-trip cookie can't be changed and runs out after 10 minutes", () => {
  const { cookie, value } = pending("apple", now);
  assert.deepEqual(readPending(cookie, now + 60_000), value);
  assert.equal(readPending(cookie, now + 11 * 60_000), null);
  const [body] = cookie.split(".");
  const forged = Buffer.from(JSON.stringify({ ...value, state: "mine" })).toString("base64url");
  assert.equal(readPending(`${forged}.${cookie.split(".")[1]}`, now), null);
  assert.equal(readPending(`${body}.wrong`, now), null);
});

test("Apple's client secret is an ES256 token signed with the business's key", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const env = { APPLE_KEY_ID: "K1", APPLE_TEAM_ID: "T1", APPLE_CLIENT_ID: "com.wekabag.web", APPLE_PRIVATE_KEY: privateKey.export({ type: "pkcs8", format: "pem" }).replace(/\n/g, "\\n") };
  const [h, b, s] = appleSecret(now, env).split(".");
  assert.deepEqual(JSON.parse(Buffer.from(h, "base64url")), { alg: "ES256", kid: "K1" });
  const body = JSON.parse(Buffer.from(b, "base64url"));
  assert.equal(body.iss, "T1");
  assert.equal(body.sub, "com.wekabag.web");
  assert.equal(body.exp - body.iat, 300);
  assert.ok(verify("sha256", Buffer.from(`${h}.${b}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
});
