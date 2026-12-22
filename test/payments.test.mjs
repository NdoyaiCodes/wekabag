// Payments: repeated notices, refunds with a reference and never more than paid, late payments. Throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-0000000000a1";
let db, shop, small;
const at = (h) => `now() + interval '${h} hours'`;

before(async () => {
  db = await freshDb();
  await db.exec(`insert into auth.users values ('${owner}'); insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner');`);
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Pay shop', 1, '00:00', '23:59', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 1, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

/** A booking in `status` with one small bag and a pending online payment of `amount` under reference `ref`. */
async function booking(status, ref, amount = 100, extra = "") {
  const id = (await db.query(`insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total, hold_expires_at)
    values (upper(substr(md5(random()::text), 1, 8)), $1, 'T', '+254000000001', ${at(30)}, ${at(32)}, $2, $3, ${extra || "now() + interval '10 minutes'"}) returning id`,
    [shop, status, amount])).rows[0].id;
  await db.query("insert into public.booking_bags (booking_id, bag_size_id, hourly_price) values ($1, $2, 50)", [id, small]);
  await db.query("insert into public.payments (booking_id, amount, method, status, provider_ref) values ($1, $2, 'mpesa', 'pending', $3)", [id, amount, ref]);
  return id;
}
const pay = async (ref, outcome = "paid") => (await db.query("select public.record_payment($1, $2, 'mpesa') r", [ref, outcome])).rows[0].r;
const status = async (id) => (await db.query("select status from public.bookings where id = $1", [id])).rows[0].status;
const events = async (id) => (await db.query("select count(*)::int n from public.events where booking_id = $1", [id])).rows[0].n;

test("the same payment notice sent three times counts once", async () => {
  const id = await booking("held", "dup-1");
  assert.equal(await pay("dup-1"), "paid");
  const seen = await events(id);
  assert.equal(await pay("dup-1"), "paid");
  assert.equal(await pay("dup-1"), "paid");
  assert.equal(await events(id), seen);
  assert.equal(await status(id), "confirmed");
});

test("money that arrives after the shelf went to someone else goes to exception, then to cancelled once refunded", async () => {
  await booking("confirmed", "first-1"); // takes the only shelf
  const late = await booking("held", "late-1", 100, "now() - interval '1 minute'");
  assert.equal(await pay("late-1"), "refund_due");
  assert.equal(await status(late), "exception");
  const mark = (amount, method, ref) => db.query("select public.mark_refunded($1, $2, $3, $4, $5) r", [late, owner, amount, method, ref]);
  assert.equal((await mark(100, "mpesa", "")).rows[0].r.error, "reference");
  assert.equal((await mark(90, "mpesa", "QX12AB34")).rows[0].r.error, "changed");
  assert.equal((await mark(100, "mpesa", "QX12AB34")).rows[0].r.ok, true);
  assert.equal(await status(late), "cancelled");
  const { rows } = await db.query("select amount, method, reference, staff_id from public.refunds where booking_id = $1", [late]);
  assert.deepEqual(rows, [{ amount: 100, method: "mpesa", reference: "QX12AB34", staff_id: owner }]);
});

test("refunds can never be more than was paid, and can't be changed afterwards", async () => {
  const id = await booking("confirmed", "cap-1", 100);
  await pay("cap-1");
  const payment = (await db.query("select id from public.payments where provider_ref = 'cap-1'")).rows[0].id;
  const refund = (amount) => db.query("insert into public.refunds (payment_id, booking_id, amount, method, reference) values ($1, $2, $3, 'cash', 'by hand') returning id", [payment, id, amount]);
  await refund(60);
  await assert.rejects(refund(41), /more than the 40 left/);
  const { rows: [{ id: rid }] } = await refund(40);
  await assert.rejects(db.query("update public.refunds set amount = 1 where id = $1", [rid]));
  await assert.rejects(db.query("delete from public.refunds where id = $1", [rid]));
});

test("a provider reversal records a refund once", async () => {
  const id = await booking("held", "rev-1");
  await pay("rev-1");
  assert.equal(await pay("rev-1", "reversed"), "refunded");
  assert.equal(await pay("rev-1", "reversed"), "refunded");
  const { rows } = await db.query("select amount, method from public.refunds where booking_id = $1", [id]);
  assert.deepEqual(rows, [{ amount: 100, method: "provider" }]);
});
