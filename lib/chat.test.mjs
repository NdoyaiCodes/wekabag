import assert from "node:assert/strict";
import test from "node:test";
import { bagsText, branchOf, canReply, codeFrom, fill, paidText, readNotice, stepOf, unknownField } from "./chat.ts";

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

const facts = { name: "Amina", code: "AB12CD34", dropoff: "", pickup: "Fri 18 Dec, 18:00", bags: "small", paid: "", owed: "", hours: "", address: "", branch: "Nairobi CBD", ticket: "https://x/1", staff: "Eric" };

test("a message gets the booking's details, and lines without one are left out", () => {
  assert.equal(fill("Hi {name},\n\nPaid: {paid}\nStill to pay: {owed}\n\nCode {code}\n", facts), "Hi Amina,\n\nCode AB12CD34");
  assert.equal(fill("Hi {name} {toString}", { ...facts, name: "{ticket} $&" }), "Hi {ticket} $& {toString}");
});

test("a mistyped detail is found before it reaches a customer", () => {
  assert.equal(unknownField("Hi {name}, {nmae}"), "{nmae}");
  assert.equal(unknownField("{constructor}"), "{constructor}");
  assert.equal(unknownField("{ name }"), "{ name }");
  assert.equal(unknownField("Hi {name} {code}"), undefined);
});

test("the message follows the customer's journey", () => {
  const now = Date.parse("2026-12-17T12:00Z"), at = (h) => new Date(now + h * 36e5).toISOString();
  const b = (status, drop, pick, checked) => stepOf({ status, drop_at: at(drop), pick_at: at(pick), events: checked === undefined ? [] : [{ action: "checked_in", created_at: at(checked) }] }, now);
  assert.equal(b("confirmed", 5, 9), "booked");
  assert.equal(b("confirmed", 2, 9), "arriving");
  assert.equal(b("confirmed", -1, 9), "arriving");
  assert.equal(b("stored", -3, 5, -3), "stored");
  assert.equal(b("stored", 0, 1, -0.1), "stored");
  assert.equal(b("stored", -3, 1, -3), "pickup");
  assert.equal(b("stored", -3, -1, -3), "late");
  assert.equal(b("collected", -3, -1), "collected");
  assert.equal(b("cancelled", 1, 2), null);
});

test("payments, bags and branch read well", () => {
  assert.equal(paidText([{ amount: 1000, method: "mpesa" }, { amount: 200, method: "location" }]), "KSh 1,200 (M-Pesa and cash)");
  assert.equal(paidText([]), "");
  assert.equal(bagsText([{ name: "Small", tag: "A1" }, { name: "Large", tag: null }]), "small (tag A1), large");
  assert.equal(branchOf({ name: "Moi Avenue", city: "Nairobi" }), "Nairobi Moi Avenue");
  assert.equal(branchOf({ name: "Nairobi CBD", city: "Nairobi" }), "Nairobi CBD");
});

test("only a booking code is read from a scanned QR", () => {
  assert.equal(codeFrom("https://wekabag.netlify.app/staff/b/ab12cd34"), "AB12CD34");
  for (const odd of ["https://evil.example/", "AB12CD34", "javascript:alert(1)", "https://x/staff/b/AB12CD34/../../y"]) assert.equal(codeFrom(odd), null);
});
