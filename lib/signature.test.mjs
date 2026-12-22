import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { signedBy } from "./signature.ts";

test("a webhook counts only when signed with our secret over the exact body", () => {
  const body = '{"data":{"reference":"abc"}}';
  const sig = (secret, algo, text = body) => createHmac(algo, secret).update(text).digest("hex");
  assert.equal(signedBy("s3cret", body, sig("s3cret", "sha512"), "sha512"), true); // Paystack
  assert.equal(signedBy("s3cret", body, "sha256=" + sig("s3cret", "sha256"), "sha256"), true); // Meta
  assert.equal(signedBy("s3cret", body, sig("other", "sha512"), "sha512"), false);
  assert.equal(signedBy("s3cret", body, sig("s3cret", "sha512", body + " "), "sha512"), false); // body changed
  assert.equal(signedBy("s3cret", body, null, "sha512"), false);
  assert.equal(signedBy("s3cret", body, "zz", "sha512"), false);
  assert.equal(signedBy(undefined, body, sig("", "sha512"), "sha512"), false); // missing secret never passes
  assert.equal(signedBy("", body, sig("", "sha512"), "sha512"), false);
});
