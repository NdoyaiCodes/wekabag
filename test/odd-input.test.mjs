// Nonsense from a browser must get a plain "no", never a crash: the booking functions answer with an error code.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";
import { cleanBags, normalisePhone, shopTime } from "../lib/booking.ts";

let db, shop, small;
before(async () => {
  db = await freshDb();
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Odd shop', 5, '00:00', '23:59', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 5, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

// The app cleans bags, phones and times first (lib/booking.ts); if anything slips past, the database still says no,
// either with an error code or by refusing the statement outright. Either way nothing is saved.
const refused = async (sql, args) => {
  try { const r = (await db.query(sql, args)).rows[0].r; return Boolean(r && r.error); } catch { return true; }
};
const quote = async (drop, pick, bags, loc = shop) =>
  refused(`select public.quote($1, now() + $2::interval, now() + $3::interval, $4) r`, [loc, drop, pick, bags]);

test("odd booking requests are refused, not saved", async () => {
  const cases = [
    ["pick-up before drop-off", "5 hours", "2 hours", { [small]: 1 }],
    ["no bags", "2 hours", "4 hours", {}],
    ["a negative bag count", "2 hours", "4 hours", { [small]: -3 }],
    ["a size from nowhere", "2 hours", "4 hours", { 999999: 1 }],
    ["a size that is not a number", "2 hours", "4 hours", { abc: 1 }],
    ["thousands of bags", "2 hours", "4 hours", { [small]: 100000 }],
    ["a year away", "365 days", "366 days", { [small]: 1 }],
    ["in the past", "-5 hours", "-2 hours", { [small]: 1 }],
  ];
  for (const [why, drop, pick, bags] of cases) {
    assert.ok(await quote(drop, pick, bags), `${why} was not refused`);
  }
  assert.ok(await quote("2 hours", "4 hours", { [small]: 1 }, 999999), "a shop from nowhere");
});

test("odd holds and codes are refused, nothing saved", async () => {
  const hold = (phone, bags) => refused(`select public.hold_from('web', $1, now() + interval '2 hours', now() + interval '4 hours', $2, 'Odd', $3, null, false, null, null, 't') r`, [shop, bags, phone]);
  assert.ok(await hold("not a phone", { [small]: 1 }));
  assert.ok(await hold("+254700000001", { [small]: "lots" }));
  assert.equal((await db.query("select count(*)::int n from public.bookings")).rows[0].n, 0, "nothing was saved");
  assert.ok((await db.query("select public.start_code('0700', 'h') r")).rows[0].r.error);
  assert.ok((await db.query("select public.use_code('+254799999999', 'never-sent') r")).rows[0].r.error);
  assert.equal((await db.query("select public.record_payment('no-such-ref', 'paid', 'mpesa') r")).rows[0].r, "unknown");
});

test("the app's own cleaning drops nonsense before it reaches the database", () => {
  assert.deepEqual(cleanBags({ abc: 1, 7: -3, 8: 100000, 9: "lots", 10: 2, "1; drop table": 1 }), { 10: 2 });
  assert.equal(normalisePhone("not a phone"), null);
  assert.equal(normalisePhone("0712 345 678"), "+254712345678");
  assert.equal(shopTime("tomorrow-ish"), null);
  assert.equal(shopTime("<script>"), null);
});
