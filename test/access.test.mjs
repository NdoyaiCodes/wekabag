// Permissions, shop limits and the audit history, on a throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-00000000000a";
const joy = "00000000-0000-4000-8000-00000000000b"; // staff at shop A only
const gone = "00000000-0000-4000-8000-00000000000c"; // staff, switched off
let db, a, b, atA, atB;

before(async () => {
  db = await freshDb();
  await db.exec(`
    insert into auth.users values ('${owner}'), ('${joy}'), ('${gone}');
    insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner'), ('${joy}', 'Joy', 'staff');
    insert into public.staff (user_id, name, role, active) values ('${gone}', 'Gone', 'staff', false);
    insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
      values ('Shop A', 10, '07:00', '22:00', 'Nairobi', 'A Road', 'A', 'A'), ('Shop B', 10, '07:00', '22:00', 'Nairobi', 'B Road', 'B', 'B');
  `);
  [a, b] = (await db.query("select id from public.locations where name in ('Shop A', 'Shop B') order by name")).rows.map((r) => r.id);
  await db.exec(`insert into public.staff_locations values ('${joy}', ${a}), ('${gone}', ${a})`);
  const booking = async (loc, code) => (await db.query(
    `insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
     values ($1, $2, 'Test', '+254000000000', now() + interval '1 day', now() + interval '1 day 2 hours', 'confirmed', 100) returning id`, [code, loc])).rows[0].id;
  atA = await booking(a, "AAAA0001");
  atB = await booking(b, "BBBB0001");
});
after(() => db.close());

const refused = (sql, params) => assert.rejects(db.query(sql, params), /not allowed/);

test("staff can act at their own shop and not at another", async () => {
  await db.query("select public.take_payment($1, $2, 0)", [atA, joy]);
  await refused("select public.take_payment($1, $2, 0)", [atB, joy]);
  await refused("select public.release_bags($1, $2, array[1]::bigint[], 'ticket_qr', null)", [atB, joy]);
  await refused("select public.count_cash($1, $2, 0)", [b, joy]);
  await refused(`select public.hold_from('walk_in', $1, now(), now() + interval '2 hours', '{}', 'W', '+254000000001', null, false, $2)`, [b, joy]);
});

test("a walk-in needs a staff member; owners work everywhere; switched-off staff can do nothing", async () => {
  await refused(`select public.hold_from('walk_in', $1, now(), now() + interval '2 hours', '{}', 'W', '+254000000001', null, false)`, [a]);
  await db.query("select public.take_payment($1, $2, 0)", [atB, owner]);
  await refused("select public.take_payment($1, $2, 0)", [atA, gone]);
});

test("refunds, settings and the team are for owners only", async () => {
  await refused("select public.mark_refunded($1, $2, 10, 'mpesa', 'QX12AB')", [atA, joy]);
  await refused("select public.set_shop_status($1, $2, 'closed')", [joy, a]);
  await refused("select public.set_staff_shops($1, $2, $3)", [joy, joy, [a, b]]);
  assert.equal((await db.query("select public.set_staff_shops($1, $2, $3) ok", [owner, joy, [b]])).rows[0].ok, true);
  await refused("select public.take_payment($1, $2, 0)", [atA, joy]); // moved to shop B
  await db.query("select public.set_staff_shops($1, $2, $3)", [owner, joy, [a]]);
});

test("sensitive actions leave a history row with before and after, and no personal details", async () => {
  await db.query("select public.cancel_booking($1, $2)", [atA, joy]);
  const [row] = (await db.query("select * from public.audit_logs where action = 'booking.cancel' and target = $1", [atA])).rows;
  assert.equal(row.staff_id, joy);
  assert.equal(row.location_id, a);
  assert.equal(row.before.status, "confirmed");
  assert.notEqual(row.after.status, "confirmed");
  assert.ok(!JSON.stringify(row).includes("+254"));
  const shops = (await db.query("select before, after from public.audit_logs where action = 'staff.shops' order by id")).rows;
  assert.deepEqual(shops[0], { before: [a], after: [b] });
});

test("a customer can still cancel through their link, recorded with no staff member", async () => {
  await db.query("select public.cancel_booking($1)", [atB]);
  const [row] = (await db.query("select staff_id from public.audit_logs where action = 'booking.cancel' and target = $1", [atB])).rows;
  assert.equal(row.staff_id, null);
});

test("the history can't be changed or removed", async () => {
  await assert.rejects(db.query("update public.audit_logs set action = 'x'"), /append-only/);
  await assert.rejects(db.query("delete from public.audit_logs"), /append-only/);
  await assert.rejects(db.query("truncate public.audit_logs"), /append-only/);
});

test("the server can't skip a guard by calling the original function", async () => {
  const { rows } = await db.query(`
    select p.proname, has_function_privilege('service_role', p.oid, 'execute') can_run
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('take_payment', 'take_payment_core', 'mark_refunded_core')`);
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.proname, r.can_run])), { take_payment: true, take_payment_core: false, mark_refunded_core: false });
});

test("two-step: only an owner can turn it on, once, and each code step works once", async () => {
  assert.equal((await db.query("select public.set_two_step($1, 'sealed', 100) ok", [joy])).rows[0].ok, false);
  assert.equal((await db.query("select public.set_two_step($1, 'sealed', 100) ok", [owner])).rows[0].ok, true);
  assert.equal((await db.query("select public.set_two_step($1, 'other', 100) ok", [owner])).rows[0].ok, false);
  const use = async (step) => (await db.query("select public.use_totp_step($1, $2) ok", [owner, step])).rows[0].ok;
  assert.equal(await use(100), false); // the code that turned it on
  assert.equal(await use(101), true);
  assert.equal(await use(101), false); // the same code again
  assert.equal(await use(99), false);
});
