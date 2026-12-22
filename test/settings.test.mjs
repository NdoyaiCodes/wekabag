// Business settings and special days change what can be booked, on a throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-00000000000a";
const joy = "00000000-0000-4000-8000-00000000000b";
let db, shop, small;
// tomorrow at a given Nairobi hour, as SQL
const at = (hours) => `((date_trunc('day', now() at time zone 'Africa/Nairobi') + interval '1 day' + interval '${hours} hours') at time zone 'Africa/Nairobi')`;
const tomorrow = `(now() at time zone 'Africa/Nairobi')::date + 1`;

before(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users values ('${owner}'), ('${joy}');
    insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner'), ('${joy}', 'Joy', 'staff');
    insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
      values ('Test shop', 20, '07:00', '22:00', 'Nairobi', 'Road', 'Mark', 'Walk');
  `);
  shop = (await db.query("select id from public.locations where name = 'Test shop'")).rows[0].id;
  await db.query("insert into public.staff_locations values ($1, $2)", [joy, shop]);
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 20, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

const quote = async (from, to) => (await db.query(`select public.quote($1, ${at(from)}, ${at(to)}, $2) q`, [shop, { [small]: 1 }])).rows[0].q;
const settings = (hold, min, stay, ahead) => db.query("select public.save_settings($1, $2, $3, $4, $5) r", [owner, hold, min, stay, ahead]);

test("the hold length comes from the settings", async () => {
  await settings(20, 1, 7, 90);
  const { rows: [{ r }] } = await db.query(`select public.hold_from('web', $1, ${at(10)}, ${at(12)}, $2, 'A', '+254000000001', null, false) r`, [shop, { [small]: 1 }]);
  const { rows: [{ minutes }] } = await db.query("select round(extract(epoch from hold_expires_at - now()) / 60) minutes from public.bookings where id = $1", [r.id]);
  assert.equal(Number(minutes), 20);
  await settings(10, 1, 7, 90);
});

test("the shortest and longest stay come from the settings", async () => {
  await settings(10, 3, 7, 90);
  assert.equal((await quote(10, 12)).error, "too_short");
  assert.equal((await quote(10, 13)).error, null);
  await settings(10, 1, 7, 90);
  assert.equal((await quote(10, 8 * 24 + 10)).error, "too_far"); // 8 days, longest is 7
  assert.equal((await quote(10, 6 * 24 + 10)).error, null);
});

test("a closed day can't be booked, and special hours replace the weekly ones", async () => {
  await db.query(`select public.save_day($1, $2, ${tomorrow}, true, null, null, 'Holiday')`, [owner, shop]);
  assert.equal((await quote(10, 12)).error, "closed");
  await db.query(`select public.save_day($1, $2, ${tomorrow}, false, '12:00', '14:00', 'Short day')`, [owner, shop]);
  assert.equal((await quote(10, 13)).error, "closed");
  assert.equal((await quote(12.5, 13.5)).error, null);
  await db.query(`select public.remove_day($1, $2, ${tomorrow})`, [owner, shop]);
  assert.equal((await quote(10, 12)).error, null);
});

test("a day in the past can't be changed, and staff can't change settings or days", async () => {
  const { rows: [{ r }] } = await db.query("select public.save_day($1, $2, current_date - 2, true, null, null, '') r", [owner, shop]);
  assert.equal(r.error, "day");
  await assert.rejects(db.query("select public.save_settings($1, 10, 1, 7, 90)", [joy]), /not allowed/);
  await assert.rejects(db.query(`select public.save_day($1, $2, ${tomorrow}, true, null, null, '')`, [joy, shop]), /not allowed/);
  assert.equal((await settings(2, 1, 7, 90)).rows[0].r.error, "settings");
});

test("closing a day or the whole shop lists the bookings someone has to sort out", async () => {
  await db.query(`insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
    values ('CONF0001', $1, 'Amina', '+254000000002', ${at(10)}, ${at(12)}, 'confirmed', 100)`, [shop]);
  const conflicts = async () => (await db.query("select code from public.closure_conflicts($1)", [shop])).rows.map((r) => r.code);
  assert.deepEqual(await conflicts(), []);
  await db.query(`select public.save_day($1, $2, ${tomorrow}, true, null, null, 'Holiday')`, [owner, shop]);
  assert.deepEqual(await conflicts(), ["CONF0001"]);
  await db.query(`select public.remove_day($1, $2, ${tomorrow})`, [owner, shop]);
  await db.query("select public.set_shop_status($1, $2, 'inactive')", [owner, shop]);
  assert.deepEqual(await conflicts(), ["CONF0001"]);
  assert.equal((await quote(10, 12)).error, "bad_request"); // closed for good takes no bookings
  const audit = (await db.query("select action from public.audit_logs order by id")).rows.map((r) => r.action);
  assert.ok(audit.includes("business.settings") && audit.includes("shop.day") && audit.includes("shop.status"));
});
