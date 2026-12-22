// Customer sign-in codes and the cancellation rule, on a throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

let db, shop;
const phone = "+254700000123";
before(async () => {
  db = await freshDb();
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Cust shop', 5, '00:00', '23:59', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
});
after(() => db.close());

const start = async (p, hash) => (await db.query("select public.start_code($1, $2) r", [p, hash])).rows[0].r;
const use = async (p, hash) => (await db.query("select public.use_code($1, $2) r", [p, hash])).rows[0].r;

test("a code works once, and only for its own phone", async () => {
  assert.equal((await start(phone, "h-111111")).ok, true);
  assert.equal((await use("+254700000999", "h-111111")).error, "expired"); // someone else's phone
  const first = await use(phone, "h-111111");
  assert.ok(first.id);
  assert.equal((await use(phone, "h-111111")).error, "expired"); // used up
  // signing in again finds the same customer
  await start(phone, "h-222222");
  assert.equal((await use(phone, "h-222222")).id, first.id);
});

test("five wrong guesses end the code, a newer code ends the older one, and codes are rate limited", async () => {
  const p = "+254700000456";
  await start(p, "h-right");
  for (let i = 0; i < 5; i++) assert.equal((await use(p, `h-wrong-${i}`)).error, "wrong");
  assert.equal((await use(p, "h-right")).error, "expired");
  await start(p, "h-old");
  assert.equal((await start(p, "h-new")).ok, true);
  assert.equal((await start(p, "h-fourth")).error, "slow_down"); // 3 in 15 minutes
  assert.equal((await use(p, "h-old")).error, "wrong"); // the older code no longer counts
  await db.query("update public.login_codes set expires_at = now() - interval '1 second' where phone = $1", [p]);
  assert.equal((await use(p, "h-new")).error, "expired");
});

test("D2: cancelling earlier gives everything back; in the last hour 50 KSh is kept", async () => {
  const book = async (dropIn, paid) => {
    const id = (await db.query(`insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
      values (upper(substr(md5(random()::text), 1, 8)), $1, 'T', $2, now() + $3::interval, now() + interval '1 day', 'confirmed', $4) returning id`,
      [shop, phone, dropIn, paid])).rows[0].id;
    await db.query("insert into public.payments (booking_id, amount, method, status, provider_ref) values ($1, $2, 'mpesa', 'paid', $3)", [id, paid, `p-${id}`]);
    const r = (await db.query("select public.cancel_booking($1) r", [id])).rows[0].r;
    const { rows } = await db.query("select status, sum(amount)::int n from public.payments where booking_id = $1 group by status order by status", [id]);
    return { fee: r.fee, money: Object.fromEntries(rows.map((x) => [x.status, x.n])) };
  };
  assert.deepEqual(await book("3 hours", 300), { fee: 0, money: { refund_due: 300 } });
  assert.deepEqual(await book("30 minutes", 300), { fee: 50, money: { paid: 50, refund_due: 250 } });
  assert.deepEqual(await book("30 minutes", 40), { fee: 40, money: { paid: 40 } });
});

test("deleting an account removes the customer and their codes, not their bookings", async () => {
  const id = (await db.query("select id from public.customers where phone = $1", [phone])).rows[0].id;
  assert.equal((await db.query("select public.delete_customer($1) r", [id])).rows[0].r, true);
  assert.equal((await db.query("select count(*)::int n from public.customers where phone = $1", [phone])).rows[0].n, 0);
  assert.ok((await db.query("select count(*)::int n from public.bookings where phone = $1", [phone])).rows[0].n > 0);
});

test("Google or Apple: same person, same account; confirming a phone joins the account that phone already has", async () => {
  const oauth = async (p, sub, email) => (await db.query("select public.oauth_customer($1, $2, $3) r", [p, sub, email])).rows[0].r;
  const first = await oauth("google", "g-1", "a@example.com");
  assert.equal((await oauth("google", "g-1", "a@example.com")).id, first.id);
  assert.notEqual((await oauth("apple", "g-1", "")).id, first.id); // Apple's ids are separate
  // a phone that already has an account: the Google sign-in moves there
  const p = "+254700000777";
  await start(p, "h-a"); const byPhone = await use(p, "h-a");
  await start(p, "h-b");
  const link = async (id, hash) => (await db.query("select public.link_phone($1, $2, $3) r", [id, p, hash])).rows[0].r;
  assert.equal((await link(first.id, "h-wrong")).error, "wrong");
  assert.equal((await link(first.id, "h-b")).id, byPhone.id);
  assert.equal((await oauth("google", "g-1", "a@example.com")).id, byPhone.id);
  assert.equal((await db.query("select count(*)::int n from public.customers where id = $1", [first.id])).rows[0].n, 0);
  // a new phone simply becomes this account's phone
  const fresh = await oauth("apple", "a-9", "");
  await start("+254700000888", "h-c");
  const joined = (await db.query("select public.link_phone($1, '+254700000888', 'h-c') r", [fresh.id])).rows[0].r;
  assert.equal(joined.id, fresh.id);
  assert.equal((await db.query("select public.link_phone($1, '+254700000888', 'h-c') r", [fresh.id])).rows[0].r.error, "has_phone");
});
