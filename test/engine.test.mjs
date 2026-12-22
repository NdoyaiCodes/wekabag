// The booking engine: status guard, double submits, the last shelf, prices, on a throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

let db, shop, small;
const at = (hours) => `((date_trunc('day', now() at time zone 'Africa/Nairobi') + interval '1 day' + interval '${hours} hours') at time zone 'Africa/Nairobi')`;
const hold = (phone, key, from = 10, to = 12) => db.query(
  `select public.hold_from('web', $1, ${at(from)}, ${at(to)}, $2, 'Test', $3, null, false, null, $4, 'terms-test') r`, [shop, { [small]: 1 }, phone, key]);

before(async () => {
  db = await freshDb();
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Engine shop', 1, '07:00', '22:00', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 1, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

const booking = async (status, extra = "") => (await db.query(
  `insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total ${extra ? ", " + extra.split("=")[0] : ""})
   values (upper(substr(md5(random()::text), 1, 8)), $1, 'T', '+254000000009', now() - interval '3 hours', now() - interval '1 hour', $2, 100 ${extra ? ", " + extra.split("=")[1] : ""}) returning id`,
  [shop, status])).rows[0].id;
const move = (id, to) => db.query("update public.bookings set status = $2 where id = $1", [id, to]);

test("only allowed status changes go through", async () => {
  const done = await booking("collected");
  await assert.rejects(move(done, "stored"), /can't go from collected to stored/);
  const gone = await booking("cancelled");
  await assert.rejects(move(gone, "confirmed"), /can't go from cancelled to confirmed/);
  const ok = await booking("confirmed");
  await move(ok, "stored");
  await move(ok, "exception");
  await move(ok, "collected");
});

test("the last shelf goes to exactly one of 20 tries, and the same form sent twice makes one booking", async () => {
  const results = [];
  for (let i = 0; i < 20; i++) results.push((await hold(`+2547000000${String(i).padStart(2, "0")}`, `key-${i}`)).rows[0].r);
  const won = results.filter((r) => r.id);
  assert.equal(won.length, 1);
  assert.ok(results.filter((r) => !r.id).every((r) => r.error === "full"));
  // the winner's phone sends the same form again
  const again = (await hold("+254700000000", "key-0")).rows[0].r;
  assert.equal(again.id, won[0].id);
  const { rows } = await db.query("select count(*)::int n, max(terms_version) terms, bool_and(terms_accepted_at is not null) accepted from public.bookings where request_key = 'key-0'");
  assert.deepEqual(rows[0], { n: 1, terms: "terms-test", accepted: true });
});

test("every started hour is charged, with no daily cap", async () => {
  const q = async (from, to) => (await db.query(`select public.quote($1, ${at(from)}, ${at(to)}, $2) q`, [shop, { [small]: 1 }])).rows[0].q;
  assert.equal((await q(10, 40)).charged, 30); // 30 hours, not capped at 8 a day
  assert.equal((await q(10, 40)).total, 30 * 50);
  assert.equal((await q(10, 10.25)).total, 50); // a quarter hour is one started hour
});

test("15 minutes' grace at pick-up, then each started hour", async () => {
  const late = async (minutes) => {
    const id = await booking("stored");
    await db.query("update public.bookings set pick_at = now() - make_interval(mins => $2) where id = $1", [id, minutes]);
    await db.query("insert into public.booking_bags (booking_id, bag_size_id, hourly_price) values ($1, $2, 50)", [id, small]);
    return (await db.query("select public.booking_owed($1) o", [id])).rows[0].o.late;
  };
  assert.equal(await late(10), 0);
  assert.equal(await late(20), 50);
  assert.equal(await late(61), 100);
});
