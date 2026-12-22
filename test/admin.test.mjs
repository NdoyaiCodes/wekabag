// M7: owner-only message retries and customer deletion. Throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-0000000000d1";
const sam = "00000000-0000-4000-8000-0000000000d2";
let db, shop;

before(async () => {
  db = await freshDb();
  await db.exec(`insert into auth.users values ('${owner}'), ('${sam}');
    insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner'), ('${sam}', 'Sam', 'staff');`);
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Admin shop', 20, '00:00', '23:59', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
});
after(() => db.close());

const booking = async (phone, status) => (await db.query(`insert into public.bookings (code, location_id, customer_name, phone, email, drop_at, pick_at, status, total, message_consent)
  values (upper(substr(md5(random()::text), 1, 8)), $1, 'Ann B', $2, 'ann@example.com', now(), now() + interval '2 hours', $3, 100, true) returning id`, [shop, phone, status])).rows[0].id;
const call = async (sql, args) => (await db.query(sql, args)).rows[0].r;

test("only the owner can retry, only failed messages, at most 5 tries", async () => {
  const id = (await db.query("insert into public.messages (phone, channel, kind, body, status, attempts) values ('+254700000009', 'whatsapp', 'reply', 'Hi', 'failed', 1) returning id")).rows[0].id;
  await assert.rejects(db.query("select public.retry_message($1, $2)", [sam, id]), /not allowed/);
  assert.equal((await call("select public.retry_message($1, $2) r", [owner, id])).ok, true);
  assert.equal((await call("select public.retry_message($1, $2) r", [owner, id])).error, "not_failed");
  await db.query("update public.messages set status = 'failed', attempts = 5 where id = $1", [id]);
  assert.equal((await call("select public.retry_message($1, $2) r", [owner, id])).error, "too_many");
});

test("forgetting a customer removes their details but keeps the bookings, never while bags are with us", async () => {
  const phone = "+254711111111";
  const open = await booking(phone, "stored");
  await db.query("insert into public.customers (phone, name) values ($1, 'Ann B')", [phone]);
  await db.query("insert into public.messages (phone, channel, kind, body, incoming, status) values ($1, 'whatsapp', 'in', 'Hello', true, 'received')", [phone]);
  await assert.rejects(db.query("select public.forget_customer($1, $2)", [sam, phone]), /not allowed/);
  assert.equal((await call("select public.forget_customer($1, $2) r", [owner, phone])).error, "open");
  await db.query("update public.bookings set status = 'collected' where id = $1", [open]);
  const pay = (await db.query("insert into public.payments (booking_id, amount, method, status) values ($1, 100, 'online', 'refund_due') returning id", [open])).rows[0].id;
  assert.equal((await call("select public.forget_customer($1, $2) r", [owner, phone])).error, "refund");
  await db.query("update public.payments set status = 'paid' where id = $1", [pay]);
  await booking(phone, "cancelled");
  assert.deepEqual(await call("select public.forget_customer($1, $2) r", [owner, phone]), { ok: true, bookings: 2 });
  const left = (await db.query("select customer_name, phone, email, message_consent from public.bookings where id = $1", [open])).rows[0];
  assert.deepEqual(left, { customer_name: "Deleted customer", phone: null, email: null, message_consent: false });
  for (const t of ["customers", "messages"]) assert.equal((await db.query(`select count(*)::int n from public.${t} where phone = $1`, [phone])).rows[0].n, 0);
  const log = (await db.query("select target, after from public.audit_logs where action = 'customer.forget'")).rows;
  assert.equal(log.length, 1);
  assert.ok(!JSON.stringify(log).includes("711111111")); // no phone number in the history
  assert.equal((await call("select public.forget_customer($1, $2) r", [owner, "0711"])).error, "phone");
});
