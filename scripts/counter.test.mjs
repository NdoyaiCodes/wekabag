// The counter rules against the development database: pay, check in, late charge, check out. Run: npm run check:db
import { test, after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.SUPABASE_URL;
const headers = { apikey: process.env.SUPABASE_SECRET_KEY, "Content-Type": "application/json" };
const send = async (path, body, method = "POST", key) => {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    method, headers: key ? { ...headers, apikey: key } : headers, body: body && JSON.stringify(body),
  });
  const text = await res.text();
  return text ? JSON.parse(text) : null;
};
const read = (path) => send(path, undefined, "GET");

const [staff] = await read("staff?select=user_id&limit=1");
const [size] = await read("bag_sizes?select=id,hourly_price&name=eq.Small");
const made = [];

// inserted directly so the test runs at any hour, whether the shop is open or not
const booking = async (hoursAgo, status) => {
  const at = (h) => new Date(Date.now() + h * 36e5).toISOString();
  const [b] = await (await fetch(`${url}/rest/v1/bookings`, {
    method: "POST", headers: { ...headers, Prefer: "return=representation" },
    body: JSON.stringify({
      code: crypto.randomUUID().slice(0, 8).toUpperCase(), location_id: 1, customer_name: "TEST", phone: "+254700000999",
      drop_at: at(-hoursAgo - 2), pick_at: at(-hoursAgo), status, total: size.hourly_price,
    }),
  })).json();
  await send("booking_bags", { booking_id: b.id, bag_size_id: size.id, hourly_price: size.hourly_price });
  const [bag] = await read(`booking_bags?booking_id=eq.${b.id}&select=id`);
  made.push(b.id);
  return { id: b.id, bag: bag.id };
};
const call = (fn, id, extra = {}) => send(`rpc/${fn}`, { p_booking: id, p_staff: staff.user_id, ...extra });
const owed = async (id) => send("rpc/booking_owed", { p_booking: id });

after(async () => {
  for (const id of made) await send(`bookings?id=eq.${id}`, { status: "expired" }, "PATCH");
});

test("no check-in until paid and tagged, and a ticket works once", async () => {
  const { id, bag } = await booking(-5, "confirmed");
  const tags = { p_tags: { [bag]: "A1" } };
  assert.equal((await call("check_in", id, tags)).error, "unpaid");
  assert.equal((await call("take_payment", id, { p_amount: 1 })).error, "changed");
  assert.deepEqual(await call("take_payment", id, { p_amount: size.hourly_price }), { ok: true });
  assert.equal((await call("check_in", id, { p_tags: {} })).error, "tags");
  assert.deepEqual(await call("check_in", id, tags), { ok: true });
  assert.deepEqual(await call("check_out", id), { ok: true });
  assert.equal((await call("check_out", id)).error, "not_stored");
  assert.equal((await call("check_in", id, tags)).error, "not_confirmed");
});

test("late hours are charged before bags are handed over, after one hour's grace", async () => {
  const near = await booking(0.5, "stored");
  assert.equal((await owed(near.id)).late, 0);
  const { id } = await booking(25.5, "stored");
  assert.equal((await owed(id)).late, 26 * size.hourly_price);
  assert.equal((await call("check_out", id)).error, "unpaid");
  assert.deepEqual(await call("take_payment", id, { p_amount: 27 * size.hourly_price }), { ok: true });
  assert.deepEqual(await call("check_out", id), { ok: true });
});

test("visitors cannot use the counter", async () => {
  const visitor = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const r = await send("rpc/check_out", { p_booking: made[0], p_staff: staff.user_id }, "POST", visitor);
  assert.equal(r.code, "42501");
});
