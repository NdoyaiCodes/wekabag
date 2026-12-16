import { test } from "node:test";
import assert from "node:assert/strict";
import { countdown, csv, dayKey, inOrder, nextUp, overdue, owes, pickingUp, reminderLink, sceneFor, spaceAhead, unpaid } from "./stats.ts";

const now = Date.parse("2026-12-16T09:00:00Z");
const booking = (over) => ({
  status: "stored", total: 200, drop_at: "2026-12-15T09:00:00Z", pick_at: "2026-12-16T06:00:00Z",
  booking_bags: [{ bag_size_id: 3, hourly_price: 50 }], payments: [], ...over,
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
  assert.ok(unpaid(b, now));
  assert.ok(!unpaid(booking({ pick_at: "2026-12-16T08:00:00Z", payments: [{ status: "paid", amount: 200 }] }), now));
  assert.deepEqual(spaceAhead([b], new Map([[3, 2]]), now).slice(0, 2), [2, 0]);
  const visit = (from, to) => booking({ status: "confirmed", drop_at: `2026-12-17T${from}:00Z`, pick_at: `2026-12-17T${to}:00Z` });
  assert.equal(spaceAhead([visit("07:00", "09:00"), visit("09:00", "11:00")], new Map(), now)[1], 1); // one leaves as the other arrives
  assert.equal(spaceAhead([visit("07:00", "09:30"), visit("09:00", "11:00")], new Map(), now)[1], 2);
});

test("exported text cannot become a spreadsheet formula", () => {
  assert.equal(csv([['=HYPERLINK("x")', "+254700", "Ann"]]), `"'=HYPERLINK(""x"")","'+254700","Ann"`);
});

test("next customer is the soonest due today, and overdue bags don't take the spot", () => {
  const late = booking({});
  const picking = booking({ pick_at: "2026-12-16T12:00:00Z" });
  const arriving = booking({ status: "confirmed", drop_at: "2026-12-16T09:25:00Z", pick_at: "2026-12-17T09:00:00Z" });
  const next = nextUp([late, picking, arriving], now);
  assert.equal(next.booking, arriving);
  assert.equal(countdown(next.at, now), "in 25 min");
  assert.equal(countdown("2026-12-16T07:30:00Z", now), "1 h 30 min late");
  assert.equal(nextUp([late], now), undefined);
});

test("reminder link carries only digits and safely encoded text", () => {
  const url = new URL(reminderLink({ customer_name: "A&text=x", phone: "+254700000000", pick_at: "2026-12-16T06:00:00Z" }));
  assert.equal(url.pathname, "/254700000000");
  assert.match(url.searchParams.get("text"), /^Hello A&text=x, .*16 Dec, 09:00/);
  assert.equal([...url.searchParams].length, 1);
});

test("late hours are owed even when the booking itself was paid", () => {
  const settled = { payments: [{ status: "paid", amount: 200 }] };
  assert.equal(owes(booking(settled), now), 150); // 3 hours late at KSh 50
  assert.equal(owes(booking({ ...settled, status: "collected" }), now), 0);
});

test("late comes first, then who is due next, then finished bookings", () => {
  const late = booking({});
  const soon = booking({ pick_at: "2026-12-16T12:00:00Z" });
  const later = booking({ status: "confirmed", drop_at: "2026-12-24T09:00:00Z", pick_at: "2026-12-24T12:00:00Z" });
  const done = booking({ status: "collected" });
  assert.deepEqual(inOrder([later, done, soon, late], now), [late, soon, later, done]);
  assert.deepEqual([late, soon, later].map((b) => pickingUp(b, now)), [false, true, false]);
});
