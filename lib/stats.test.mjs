import { test } from "node:test";
import assert from "node:assert/strict";
import { change, chargedHours, countdown, missed, freeTags, isOpen, openHours, shelfUse, shelfText, csv, dayKey, inOrder, nextUp, overdue, owes, pickingUp, sceneFor, spaceAhead, unpaid } from "./stats.ts";

const now = Date.parse("2026-12-16T09:00:00Z");
const shop = { opens_at: "08:00:00", closes_at: "20:00:00", closed_weekdays: [7] };
const booking = (over) => ({
  status: "stored", total: 200, day_hours: 8, drop_at: "2026-12-15T09:00:00Z", pick_at: "2026-12-16T06:00:00Z",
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
  assert.equal(countdown(new Date(now - 26 * 36e5).toISOString(), now), "1 day 2 h late");
  assert.equal(countdown(new Date(now - 31 * 864e5).toISOString(), now), "31 days late");
  assert.equal(nextUp([late], now), undefined);
});

test("late hours are owed even when the booking itself was paid", () => {
  const settled = { payments: [{ status: "paid", amount: 200 }] };
  assert.equal(owes(booking(settled), now), 150); // 3 hours late at KSh 50
  assert.equal(owes(booking({ ...settled, status: "collected" }), now), 0);
});

test("a full day never costs more than the daily maximum", () => {
  assert.deepEqual([1, 8, 20, 24, 25, 71].map((h) => chargedHours(h, 8)), [1, 8, 8, 8, 9, 24]);
});

test("someone who did not come stops holding up the next customer", () => {
  const gone = booking({ status: "confirmed", drop_at: "2026-12-16T07:30:00Z", pick_at: "2026-12-16T15:00:00Z" });
  const picking = booking({ pick_at: "2026-12-16T12:00:00Z" });
  assert.ok(missed(gone, now));
  assert.equal(nextUp([gone, picking], now).booking, picking);
});

test("late comes first, then who is due next, then finished bookings", () => {
  const late = booking({});
  const soon = booking({ pick_at: "2026-12-16T12:00:00Z" });
  const later = booking({ status: "confirmed", drop_at: "2026-12-24T09:00:00Z", pick_at: "2026-12-24T12:00:00Z" });
  const done = booking({ status: "collected" });
  assert.deepEqual(inOrder([later, done, soon, late], now), [late, soon, later, done]);
  assert.deepEqual([late, soon, later].map((b) => pickingUp(b, now)), [false, true, false]);
});

test("opening hours follow the shop's own settings", () => {
  const at = (t) => Date.parse(`2026-12-${t}:00+03:00`);
  assert.deepEqual(["16T07:59", "16T08:00", "16T20:00", "20T12:00"].map((t) => isOpen(shop, at(t))), [false, true, false, false]); // the 20th is a Sunday
  assert.equal(openHours(shop).length, 13);
});

test("shelves by bag size, free tags and the weekly comparison", () => {
  const sizes = [{ id: 1, name: "Small", shelves: 25 }, { id: 2, name: "Medium", shelves: 2 }, { id: 3, name: "Large", shelves: 1 }];
  const bag = (id, size, shelf = null) => ({ id, tag: `A${id}`, bag_size_id: size, hourly_price: 50, shelf_size_id: shelf });
  const stored = [{ code: "X", customer_name: "Ann", booking_bags: [bag(1, 1), bag(2, 1, 2), bag(3, 3)] }];
  const use = shelfUse(stored, sizes);
  assert.deepEqual(use.map((s) => [s.used, s.left]), [[1, 24], [1, 1], [1, 0]]); // the small bag moved up sits on a medium shelf
  assert.equal(use[1].bags[0].moved, true);
  assert.equal(shelfText(use), "Small 24 free · Medium 1 free · Large full");
  assert.deepEqual(freeTags(["A1", "a3", null, "Z9"], 3), ["A2", "A4", "A5"]);
  assert.deepEqual([change(112, 100), change(50, 100), change(100, 100), change(5, 0)], ["12% up on the week before", "50% down on the week before", "Same as the week before", ""]);
});
