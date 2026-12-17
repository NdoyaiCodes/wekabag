import assert from "node:assert/strict";
import test from "node:test";
import { canReply, codeFrom, readNotice, thanks } from "./chat.ts";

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

test("the thank-you message carries the booking, the payment and who checked the bags in", () => {
  const b = {
    customer_name: "Amina", code: "AB12CD34", pick: "Thu 17 Dec, 18:00", bags: [{ name: "Small", tag: "A1" }, { name: "Large", tag: null }],
    paid: [{ amount: 1000, method: "mpesa" }, { amount: 200, method: "location" }], ticket: "https://x/1", hours: "07:00 to 22:00",
    note: "Thank you!", staff: "Eric", shop: { name: "Moi Avenue", city: "Nairobi" },
  };
  const text = thanks(b);
  assert.match(text, /small \(tag A1\), large\n/);
  assert.match(text, /Paid: KSh 1,200 \(M-Pesa and cash\)/);
  assert.ok(text.endsWith("Thank you!\nEric, Nairobi Moi Avenue branch, Wekabag"));
  assert.ok(thanks({ ...b, paid: [], shop: { name: "Nairobi CBD", city: "Nairobi" } }).endsWith("Eric, Nairobi CBD branch, Wekabag"));
});

test("only a booking code is read from a scanned QR", () => {
  assert.equal(codeFrom("https://wekabag.netlify.app/staff/b/ab12cd34"), "AB12CD34");
  for (const odd of ["https://evil.example/", "AB12CD34", "javascript:alert(1)", "https://x/staff/b/AB12CD34/../../y"]) assert.equal(codeFrom(odd), null);
});
