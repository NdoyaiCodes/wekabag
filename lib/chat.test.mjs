import assert from "node:assert/strict";
import test from "node:test";
import { canReply, readNotice } from "./chat.ts";

const notice = (value, field = "messages") => ({ entry: [{ changes: [{ field, value: { metadata: { phone_number_id: "1" }, ...value } }] }] });

test("reads messages and delivery news meant for our number only", () => {
  const value = {
    contacts: [{ wa_id: "254700001011", profile: { name: "Amina" } }],
    messages: [{ from: "254700001011", id: "a", type: "text", text: { body: " Hi " } }, { from: "254700001011", id: "b", type: "image" }, { id: "c" }, { from: "x", id: "d" }],
    statuses: [{ id: "e", status: "read" }, {}],
  };
  const { received, news } = readNotice(notice(value), "1");
  assert.deepEqual(received[0], { phone: "+254700001011", name: "Amina", id: "a", body: "Hi" });
  assert.match(received[1].body, /image/);
  assert.equal(received.length, 2);
  assert.deepEqual(news, [{ id: "e", status: "read" }]);
  assert.deepEqual(readNotice(notice(value), "2"), { received: [], news: [] });
  for (const odd of [null, {}, { entry: 5 }, { entry: [null] }, notice({}, "other")]) assert.deepEqual(readNotice(odd, "1"), { received: [], news: [] });
});

test("free text is allowed for 24 hours after the customer wrote", () => {
  const now = Date.parse("2026-12-17T12:00Z");
  assert.equal(canReply("2026-12-16T12:00:01Z", now), true);
  assert.equal(canReply("2026-12-16T12:00:00Z", now), false);
  assert.equal(canReply(null, now), false);
});
