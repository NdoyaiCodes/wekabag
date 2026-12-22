// Spec 14 checks not covered elsewhere: holds that run out, extensions re-checking space,
// one refund per amount owed, and money that adds up. Throwaway database.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

const owner = "00000000-0000-4000-8000-0000000000e1";
let db, shop, small;
const at = (hours) => `((date_trunc('day', now() at time zone 'Africa/Nairobi') + interval '1 day' + interval '${hours} hours') at time zone 'Africa/Nairobi')`;
const hold = async (phone, from, to) => (await db.query(
  `select public.hold_from('web', $1, ${at(from)}, ${at(to)}, $2, 'Test', $3, null, false, null, $4, 'terms-test') r`,
  [shop, { [small]: 1 }, phone, `k-${phone}-${from}`])).rows[0].r;

before(async () => {
  db = await freshDb();
  await db.exec(`insert into auth.users values ('${owner}'); insert into public.staff (user_id, name, role) values ('${owner}', 'Owner', 'owner');`);
  shop = (await db.query(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Spec shop', 1, '07:00', '22:00', 'Nairobi', 'Road', 'Mark', 'Walk') returning id`)).rows[0].id;
  small = (await db.query("insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank) values ($1, 'Small', 50, 1, 1, 1) returning id", [shop])).rows[0].id;
});
after(() => db.close());

test("an active hold takes the last shelf; once it runs out the shelf is free again", async () => {
  const first = await hold("+254700000101", 8, 9);
  assert.ok(first.id);
  assert.equal((await hold("+254700000102", 8, 9)).error, "full");
  await db.query("update public.bookings set hold_expires_at = now() - interval '1 minute' where id = $1", [first.id]);
  assert.ok((await hold("+254700000102", 8, 9)).id);
});

test("more time is refused when someone else has the shelf then", async () => {
  const a = await hold("+254700000201", 12, 13);
  const b = await hold("+254700000202", 14, 15);
  await db.query("update public.bookings set status = 'confirmed' where id in ($1, $2)", [a.id, b.id]);
  const extend = async (to) => (await db.query(`select public.extend_booking($1, ${at(to)}, true, null) r`, [a.id])).rows[0].r;
  assert.equal((await extend(14.5)).error, "full");
  assert.equal((await extend(13.5)).total, 2 * 50); // up to the other booking is fine: two started hours
});

test("a refund is recorded once, and payments, refunds and totals add up", async () => {
  const { id } = await hold("+254700000301", 17, 18);
  await db.query("update public.bookings set status = 'cancelled' where id = $1", [id]);
  await db.query("insert into public.payments (booking_id, amount, method, status) values ($1, 50, 'online', 'refund_due'), ($1, 30, 'online', 'paid')", [id]);
  const refund = async () => (await db.query("select public.mark_refunded($1, $2, 50, 'mpesa', 'QX12AB34') r", [id, owner])).rows[0].r;
  assert.deepEqual(await refund(), { ok: true });
  assert.equal((await refund()).error, "changed"); // a second click does nothing
  const { rows: [sum] } = await db.query(`select
      (select coalesce(sum(amount), 0)::int from public.payments where status in ('paid', 'refund_due', 'refunded')) taken,
      (select coalesce(sum(amount), 0)::int from public.refunds) back,
      (select coalesce(sum(amount), 0)::int from public.payments where status = 'refunded') refunded,
      (select coalesce(sum(amount), 0)::int from public.payments where status = 'paid') kept`);
  assert.equal(sum.back, sum.refunded); // every refunded payment has its refund row, no more
  assert.equal(sum.taken - sum.back, sum.kept); // money in minus money back is what we keep
});
