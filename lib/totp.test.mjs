import { test } from "node:test";
import assert from "node:assert/strict";
import { base32, codeAt, matchStep, newSecret, seal, unseal } from "./totp.ts";

// RFC 6238 appendix B, SHA-1, last six digits
const rfc = base32(Buffer.from("12345678901234567890"));

test("codes match the published examples", () => {
  assert.equal(rfc, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(codeAt(rfc, Math.floor(59 / 30)), "287082");
  assert.equal(codeAt(rfc, Math.floor(1111111109 / 30)), "081804");
  assert.equal(codeAt(rfc, Math.floor(1234567890 / 30)), "005924");
});

test("a code works within 30 seconds of drift and not beyond", () => {
  const now = 1234567890_000;
  const step = Math.floor(now / 30_000);
  assert.equal(matchStep(rfc, "005924", now), step);
  assert.equal(matchStep(rfc, codeAt(rfc, step - 1), now), step - 1);
  assert.equal(matchStep(rfc, codeAt(rfc, step + 1), now), step + 1);
  assert.equal(matchStep(rfc, codeAt(rfc, step - 2), now), null);
  assert.equal(matchStep(rfc, "12345", now), null);
  assert.equal(matchStep(rfc, "abcdef", now), null);
});

test("a sealed secret opens only with the same key and untouched", () => {
  const secret = newSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  const sealed = seal(secret, "key one");
  assert.equal(unseal(sealed, "key one"), secret);
  assert.equal(unseal(sealed, "key two"), null);
  assert.equal(unseal(sealed.slice(0, -2) + (sealed.endsWith("A") ? "B" : "A") + sealed.slice(-1), "key one"), null);
});
