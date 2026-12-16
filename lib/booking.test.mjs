import { test } from "node:test";
import assert from "node:assert/strict";
import { normalisePhone, shopTime, cleanBags } from "./booking.ts";

test("phone numbers", () => {
  for (const ok of ["0712 345 678", "254712345678", "+254712345678"]) assert.equal(normalisePhone(ok), "+254712345678");
  for (const bad of ["", "12345", "07x2345678", "+0712345678"]) assert.equal(normalisePhone(bad), null);
});

test("shop time", () => {
  assert.equal(shopTime("2026-12-20T09:30"), "2026-12-20T09:30+03:00");
  assert.equal(shopTime("2026-13-40T99:99"), null);
  assert.equal(shopTime("tomorrow"), null);
});

test("bags", () => {
  assert.deepEqual(cleanBags({ 1: "2", 2: 0, 3: -1, x: 1, 4: 1.5, 5: 11 }), { 1: 2 });
});
