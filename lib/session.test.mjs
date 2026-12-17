import { test } from "node:test";
import assert from "node:assert/strict";
import { makeSession, readSession, SESSION_SECONDS } from "./session.ts";

const id = "11111111-2222-3333-4444-555555555555";

test("a session is read back only if untouched, current and signed with our key", () => {
  const token = makeSession(id, "key", 0);
  assert.deepEqual(readSession(token, "key", 1000), { userId: id, since: 0 });
  assert.equal(readSession(token, "other key", 1000), null);
  assert.equal(readSession(token.replace("1111", "9999"), "key", 1000), null);
  assert.equal(readSession(token.replace(`.${SESSION_SECONDS}.`, ".9999999999."), "key", 1000), null);
  assert.equal(readSession(token, "key", SESSION_SECONDS * 1000 + 1), null);
  assert.equal(readSession("", "key"), null);
});
