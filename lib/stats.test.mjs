import { test } from "node:test";
import assert from "node:assert/strict";
import { csv, dayKey, overdue, sceneFor, spaceAhead, unpaid } from "./stats.ts";

const now = Date.parse("2026-12-16T09:00:00Z");
const booking = (over) => ({
  status: "stored", total: 200, drop_at: "2026-12-15T09:00:00Z", pick_at: "2026-12-16T06:00:00Z",
  booking_bags: [{ bag_size_id: 3 }], payments: [], ...over,
});

test("days follow Nairobi time, not the server's", () => {
  assert.equal(dayKey("2026-12-16T22:00:00Z"), "2026-12-17");
  assert.equal(sceneFor(6), "day");
  assert.equal(sceneFor(17), "evening");
  assert.equal(sceneFor(2), "night");
});

test("overdue bags still take space today, and unpaid is spotted", () => {
  const b = booking({});
  assert.ok(overdue(b, now));
  assert.ok(unpaid(b));
  assert.ok(!unpaid(booking({ payments: [{ status: "paid", amount: 200 }] })));
  assert.deepEqual(spaceAhead([b], new Map([[3, 2]]), now).slice(0, 2), [2, 0]);
});

test("exported text cannot become a spreadsheet formula", () => {
  assert.equal(csv([['=HYPERLINK("x")', "+254700", "Ann"]]), `"'=HYPERLINK(""x"")","'+254700","Ann"`);
});
