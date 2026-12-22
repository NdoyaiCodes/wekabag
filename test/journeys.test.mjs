// End-to-end journeys, one per milestone, through the same database functions the app calls.
// Each journey runs from start to finish on one throwaway database; the last one backs it all up and restores it.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";
import { restoreSql, tables } from "../scripts/restore-sql.mjs";

const owner = "00000000-0000-4000-8000-0000000000f1";
const sam = "00000000-0000-4000-8000-0000000000f2"; // staff, will work at shop A only
let db, shopA, shopB, small, large;

const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
const call = async (sql, args = []) => (await one(sql, args)).r;
const hours = (h) => `now() + interval '${h} hours'`;
/** A booking request as the website sends it: two small bags and one large. */
const hold = (source, from, to, phone, staff = null, shop = shopA) => call(
  `select public.hold_from($1, $2, ${hours(from)}, ${hours(to)}, $3, 'Journey Customer', $4, 'j@example.com', true, $5, $6, 'terms-1') r`,
  [source, shop, { [small]: 2, [large]: 1 }, phone, staff, `key-${phone}-${from}`]);
const status = async (id) => (await one("select status from public.bookings where id = $1", [id])).status;
const owed = async (id) => (await call("select public.booking_owed($1) r", [id])).owed;
const bags = async (id) => (await db.query("select id from public.booking_bags where booking_id = $1 order by id", [id])).rows.map((r) => Number(r.id));

before(async () => {
  db = await freshDb();
  await db.exec(`insert into auth.users values ('${owner}'), ('${sam}');
    insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner'), ('${sam}', 'Sam', 'staff');`);
  const shop = async (name) => (await one(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ($1, 50, '00:00', '23:59', 'Nairobi', 'Moi Avenue', 'Archives', 'Walk north') returning id`, [name])).id;
  shopA = await shop("Journey A");
  shopB = await shop("Journey B");
  const size = async (loc, name, price, rank) => (await one(
    "insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, $2, $3, 1, 10, $4) returning id", [loc, name, price, rank])).id;
  small = await size(shopA, "Small", 50, 1);
  large = await size(shopA, "Large", 120, 3);
  await size(shopB, "Small", 50, 1);
});
after(() => db.close());

test("M1: the owner gives Sam one shop; Sam works there only, and not at all once switched off; each step is in the history", async () => {
  const historyBefore = (await one("select count(*)::int n from public.audit_logs")).n;
  assert.equal(await call("select public.set_staff_shops($1, $2, $3) r", [owner, sam, [shopA]]), true);
  await assert.rejects(db.query("select public.set_staff_shops($1, $2, $3)", [sam, sam, [shopA, shopB]]), /not allowed/); // staff can't give themselves shops

  const here = await hold("walk_in", 1, 3, "+254711000001", sam);
  assert.ok(here.id, "Sam can take a walk-in at shop A");
  await assert.rejects(hold("walk_in", 1, 3, "+254711000002", sam, shopB), /not allowed/);

  assert.equal(await call("select public.set_staff_active($1, $2, false) r", [owner, sam]), true);
  await assert.rejects(hold("walk_in", 1, 3, "+254711000003", sam), /not allowed/);
  assert.equal(await call("select public.set_staff_active($1, $2, true) r", [owner, sam]), true);
  assert.ok((await one("select count(*)::int n from public.audit_logs")).n > historyBefore);
});

test("M2: the owner's settings change real behaviour, and a closed day can't be booked", async () => {
  const cfg = await one("select hold_minutes, min_hours, max_stay_days, max_advance_days from public.business_settings");
  assert.deepEqual(await call("select public.save_settings($1, 20, $2, $3, $4) r", [owner, cfg.min_hours, cfg.max_stay_days, cfg.max_advance_days]), { ok: true });
  const held = await hold("web", 5, 7, "+254711000010");
  const minutes = (await one("select round(extract(epoch from hold_expires_at - now()) / 60)::int m from public.bookings where id = $1", [held.id])).m;
  assert.ok(minutes >= 19 && minutes <= 20, `hold lasts the 20 minutes set, got ${minutes}`);
  await assert.rejects(db.query("select public.save_settings($1, 20, 1, 7, 30)", [sam]), /not allowed/);

  const day = (await one("select (now() at time zone 'Africa/Nairobi' + interval '3 days')::date d")).d;
  assert.deepEqual(await call("select public.save_day($1, $2, $3, true, null, null, 'Holiday') r", [owner, shopA, day]), { ok: true });
  const onClosedDay = await call(`select public.hold_from('web', $1, (($2::date + time '10:00') at time zone 'Africa/Nairobi'), (($2::date + time '12:00') at time zone 'Africa/Nairobi'),
    $3, 'X', '+254711000011', null, false, null, 'closed-day', 'terms-1') r`, [shopA, day, { [small]: 1 }]);
  assert.equal(onClosedDay.error, "closed");
  await call("select public.remove_day($1, $2, $3) r", [owner, shopA, day]);
  await call("select public.save_settings($1, $2, $3, $4, $5) r", [owner, cfg.hold_minutes, cfg.min_hours, cfg.max_stay_days, cfg.max_advance_days]);
});

let online; // the online customer's booking, used again in M5 and M7

test("M3 + M4: an online booking is priced, held, survives a failed payment, and is confirmed once by a paid one", async () => {
  const quote = await call(`select public.quote($1, ${hours(24)}, ${hours(26.5)}, $2) r`, [shopA, { [small]: 2, [large]: 1 }]);
  assert.equal(quote.total, 3 * (2 * 50 + 120)); // 2.5 hours = 3 started hours
  const held = await hold("web", 24, 26.5, "+254722000001");
  online = held.id;
  assert.equal((await hold("web", 24, 26.5, "+254722000001")).id, online, "the same form sent twice is one booking");
  assert.equal(await status(online), "held");
  const total = (await one("select total from public.bookings where id = $1", [online])).total;
  assert.equal(total, quote.total);

  // the website starts a payment; the provider says it failed, then a second try succeeds
  await db.query("insert into public.payments (booking_id, amount, method, status, provider_ref) values ($1, $2, 'online', 'pending', 'try-1')", [online, total]);
  assert.equal(await call("select public.record_payment('try-1', 'failed', 'mpesa') r"), "failed");
  assert.equal(await status(online), "held");
  await db.query("insert into public.payments (booking_id, amount, method, status, provider_ref) values ($1, $2, 'online', 'pending', 'try-2')", [online, total]);
  assert.equal(await call("select public.record_payment('try-2', 'paid', 'mpesa') r"), "paid");
  assert.equal(await call("select public.record_payment('try-2', 'paid', 'mpesa') r"), "paid"); // the notice arrives twice
  assert.equal(await status(online), "confirmed");
  assert.equal(await owed(online), 0);
  assert.equal((await one("select count(*)::int n from public.payments where booking_id = $1 and status = 'paid'", [online])).n, 1);
});

test("M5: the customer signs in with a WhatsApp code, cancels in time, and is owed everything back", async () => {
  const phone = "+254722000001";
  assert.deepEqual(await call("select public.start_code($1, 'hash-1') r", [phone]), { ok: true });
  assert.equal((await call("select public.use_code($1, 'wrong') r", [phone])).error !== undefined, true);
  const signedIn = await call("select public.use_code($1, 'hash-1') r", [phone]);
  assert.ok(signedIn.id, "the right code signs in");
  assert.ok((await call("select public.use_code($1, 'hash-1') r", [phone])).error, "a code works once");
  const mine = (await db.query("select id from public.bookings where phone = $1", [phone])).rows.map((r) => r.id);
  assert.deepEqual(mine, [online], "their bookings are the ones made with their phone");

  assert.deepEqual(await call("select public.cancel_booking($1, null) r", [online]), { ok: true, fee: 0 }); // more than an hour before drop-off
  assert.equal(await status(online), "cancelled");
  const due = (await one("select coalesce(sum(amount), 0)::int n from public.payments where booking_id = $1 and status = 'refund_due'", [online])).n;
  assert.equal(due, (await one("select total from public.bookings where id = $1", [online])).total);
});

test("M6: at the counter the bags are counted and tagged, go back two at a time, one goes missing and is found, and the booking ends", async () => {
  const { id } = await hold("web", 2, 6, "+254733000001");
  await db.query("insert into public.payments (booking_id, amount, method, status, provider_ref) select id, total, 'online', 'pending', 'm6-pay' from public.bookings where id = $1", [id]);
  await call("select public.record_payment('m6-pay', 'paid', 'mpesa') r");
  await db.query("update public.bookings set drop_at = now() - interval '10 minutes' where id = $1", [id]); // the customer has arrived
  const [b1, b2, b3] = await bags(id);
  const tags = { [b1]: "J1", [b2]: "J2", [b3]: "J3" };
  assert.equal((await call("select public.check_in($1, $2, $3, '{}', 2) r", [id, sam, tags])).error, "count_fewer");
  assert.deepEqual(await call("select public.check_in($1, $2, $3, '{}', 3) r", [id, sam, tags]), { ok: true });
  assert.equal(await status(id), "stored");

  assert.equal((await call("select public.release_bags($1, $2, $3, null, null) r", [id, sam, [b1]])).error, "verify");
  assert.deepEqual(await call("select public.release_bags($1, $2, $3, 'ticket_qr', null) r", [id, sam, [b1, b2]]), { ok: true, left: 1 });
  assert.equal(await status(id), "stored", "the last bag is still here");

  assert.ok((await call("select public.mark_bag_missing($1, $2, 'Not on M3') r", [sam, b3])).ok);
  assert.equal((await one("select count(*)::int n from public.incidents where bag_id = $1 and severity = 'critical'", [b3])).n, 1);
  assert.equal((await call("select public.release_bags($1, $2, $3, 'ticket_qr', null) r", [id, sam, [b3]])).error, "already_released");
  assert.deepEqual(await call("select public.mark_bag_found($1, $2) r", [sam, b3]), { ok: true });
  assert.deepEqual(await call("select public.release_bags($1, $2, $3, 'id_document', null) r", [id, sam, [b3]]), { ok: true, left: 0 });
  assert.equal(await status(id), "collected");

  const history = (await db.query("select action from public.custody_events where booking_id = $1 order by id", [id])).rows.map((r) => r.action);
  assert.deepEqual(history, ["checked_in", "checked_in", "checked_in", "released", "released", "missing", "found", "released"]);
});

test("Walk-in: Sam books at the counter, takes cash, and late hours must be paid before the bags go back", async () => {
  const { id } = await hold("walk_in", 0.5, 2, "+254744000001", sam);
  const due = await owed(id);
  assert.ok(due > 0);
  assert.equal((await call("select public.take_payment($1, $2, $3) r", [id, sam, due - 1])).error, "changed"); // the amount must match
  assert.deepEqual(await call("select public.take_payment($1, $2, $3) r", [id, sam, due]), { ok: true });
  assert.equal(await status(id), "confirmed");
  await db.query("update public.bookings set drop_at = now() - interval '5 hours', pick_at = now() - interval '3 hours' where id = $1", [id]);
  const [x, y, z] = await bags(id);
  assert.deepEqual(await call("select public.check_in($1, $2, $3, '{}', 3) r", [id, sam, { [x]: "W1", [y]: "W2", [z]: "W3" }]), { ok: true });

  const late = await owed(id);
  assert.ok(late > 0, "three hours late is owed");
  assert.equal((await call("select public.release_bags($1, $2, $3, 'ticket_qr', null) r", [id, sam, [x, y, z]])).error, "unpaid");
  assert.deepEqual(await call("select public.take_payment($1, $2, $3) r", [id, sam, late]), { ok: true });
  assert.deepEqual(await call("select public.release_bags($1, $2, $3, 'ticket_qr', null) r", [id, sam, [x, y, z]]), { ok: true, left: 0 });
  assert.equal(await status(id), "collected");
});

test("M7: the owner records the refund once, retries a failed message, and deletes a customer's details on request", async () => {
  const due = (await one("select coalesce(sum(amount), 0)::int n from public.payments where booking_id = $1 and status = 'refund_due'", [online])).n;
  await assert.rejects(db.query("select public.mark_refunded($1, $2, $3, 'mpesa', 'QX99ZZ11')", [online, sam, due]), /not allowed/);
  assert.deepEqual(await call("select public.mark_refunded($1, $2, $3, 'mpesa', 'QX99ZZ11') r", [online, owner, due]), { ok: true });
  assert.equal((await call("select public.mark_refunded($1, $2, $3, 'mpesa', 'QX99ZZ11') r", [online, owner, due])).error, "changed");
  const money = await one(`select (select coalesce(sum(amount), 0) from public.refunds)::int back,
    (select coalesce(sum(amount), 0) from public.payments where status = 'refunded')::int refunded`);
  assert.equal(money.back, money.refunded);

  const message = (await one("insert into public.messages (phone, channel, kind, body, status, attempts) values ('+254722000001', 'whatsapp', 'reply', 'Your bags are ready', 'failed', 1) returning id")).id;
  assert.deepEqual(await call("select public.retry_message($1, $2) r", [owner, message]), { ok: true, phone: "+254722000001", body: "Your bags are ready" });
  assert.equal(await call("select public.reply_sent($1, null) r", [message]), true); // WhatsApp refused it again: back to failed, two tries
  assert.deepEqual(await one("select status, attempts from public.messages where id = $1", [message]), { status: "failed", attempts: 2 });

  assert.deepEqual(await call("select public.forget_customer($1, '+254722000001') r", [owner]), { ok: true, bookings: 1 });
  assert.deepEqual(await one("select customer_name, phone, email from public.bookings where id = $1", [online]), { customer_name: "Deleted customer", phone: null, email: null });
  assert.equal((await one("select count(*)::int n from public.customers where phone = '+254722000001'")).n, 0);
});

test("M0: everything the journeys made backs up and restores into an empty database, row for row", async () => {
  const backup = { tables: {} };
  for (const t of tables) backup.tables[t] = (await db.query(`select * from public.${t}`)).rows.map((r) => JSON.parse(JSON.stringify(r)));
  const target = await freshDb();
  await target.exec(`insert into auth.users values ('${owner}'), ('${sam}');`);
  await target.exec(restoreSql(backup));
  for (const t of tables) {
    if (t === "audit_logs") continue; // the history is restored only into a database with none (checked in restore.test.mjs)
    const n = (await target.query(`select count(*)::int n from public.${t}`)).rows[0].n;
    assert.equal(n, backup.tables[t].length, `${t} came back whole`);
  }
  await target.close();
});
