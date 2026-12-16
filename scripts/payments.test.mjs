// Payment rules against the development database: success, failure, repeat, late. Run: npm run check:db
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

const day = new Date(Date.now() + 70 * 864e5).toISOString().slice(0, 10);
const times = { p_location: 1, p_drop: `${day}T09:00+03:00`, p_pick: `${day}T18:00+03:00` };
const sizes = Object.fromEntries((await read("bag_sizes?location_id=eq.1&select=id,name")).map((s) => [s.name, s.id]));
const run = Date.now();
const made = [];
let n = 0;

const hold = async (bags = { [sizes.Small]: 1 }) => {
  const r = await send("rpc/create_hold", {
    ...times, p_bags: bags, p_name: "TEST", p_phone: `+2547000010${String(++n).padStart(2, "0")}`, p_email: "", p_consent: false,
  });
  assert.ok(r.id, `hold failed: ${r.error}`);
  made.push(r.id);
  return r.id;
};
const order = async (booking_id) => {
  const ref = `test-${run}-${++n}`;
  await send("payments", { booking_id, amount: 200, method: "online", status: "pending", provider_ref: ref });
  return ref;
};
const record = (ref, outcome) => send("rpc/record_payment", { p_ref: ref, p_outcome: outcome, p_method: "mpesa" });
const status = async (id) => (await read(`bookings?id=eq.${id}&select=status`))[0].status;
const lapse = (id) => send(`bookings?id=eq.${id}`, { hold_expires_at: "2020-01-01T00:00Z" }, "PATCH");
const release = async () => {
  for (const id of made.splice(0)) await send(`bookings?id=eq.${id}`, { status: "expired" }, "PATCH");
};
after(release);

test("success confirms once, however often it is reported", async () => {
  const id = await hold();
  const ref = await order(id);
  assert.equal(await record(ref, "paid"), "paid");
  assert.equal(await record(ref, "paid"), "paid");
  assert.equal(await status(id), "confirmed");
  assert.equal((await read(`events?booking_id=eq.${id}&action=eq.payment_paid&select=id`)).length, 1);
});

test("failure keeps the hold, and a second payment for a paid booking is refunded", async () => {
  const id = await hold();
  assert.equal(await record(await order(id), "failed"), "failed");
  assert.equal(await status(id), "held");
  assert.equal(await record(await order(id), "paid"), "paid");
  assert.equal(await record(await order(id), "paid"), "refund_due");
});

test("wrong amount never confirms", async () => {
  const id = await hold();
  assert.equal(await record(await order(id), "mismatch"), "refund_due");
  assert.equal(await status(id), "held");
});

test("late payment: confirmed if space remains", async () => {
  const id = await hold();
  const ref = await order(id);
  await lapse(id);
  assert.equal(await record(ref, "paid"), "paid");
  assert.equal(await status(id), "confirmed");
});

test("late payment: refunded if the space has gone", async () => {
  await release();
  const ten = { [sizes.Large]: 10 }; // 20 of 40 spaces
  const late = await hold(ten);
  const ref = await order(late);
  await lapse(late);
  await hold(ten);
  await hold(ten);
  assert.equal(await record(ref, "paid"), "refund_due");
  assert.equal(await status(late), "expired");
});

test("phone prompts: right amount only, one at a time, and a late fee still counts", async () => {
  await release();
  const id = await hold();
  const [staff] = await read("staff?select=user_id&limit=1");
  const start = (p_amount, p_ref) => send("rpc/start_prompt", { p_booking: id, p_staff: staff.user_id, p_amount, p_method: "airtel", p_ref });
  assert.equal((await start(1, `WB-x-${run}a`)).error, "changed");
  assert.deepEqual(await start(200, `WB-x-${run}b`), { ok: true });
  assert.equal((await start(200, `WB-x-${run}c`)).error, "waiting");
  assert.equal(await send("rpc/record_payment", { p_ref: `WB-x-${run}b`, p_outcome: "paid", p_method: "" }), "paid");
  assert.equal((await read(`payments?provider_ref=eq.WB-x-${run}b&select=method`))[0].method, "airtel");
  assert.equal((await start(200, `WB-x-${run}d`)).error, "changed"); // nothing left to pay
  const late = new Date(Date.now() - 5 * 36e5).toISOString();
  await send(`bookings?id=eq.${id}`, { status: "stored", drop_at: "2026-01-01T09:00+03:00", pick_at: late }, "PATCH");
  assert.deepEqual(await start(200, `WB-x-${run}e`), { ok: true });
  assert.equal(await send("rpc/record_payment", { p_ref: `WB-x-${run}e`, p_outcome: "paid", p_method: "" }), "paid");
});

test("pay at the shop confirms, and visitors cannot mark anything paid", async () => {
  await release();
  const id = await hold();
  assert.deepEqual(await send("rpc/confirm_at_location", { p_booking: id }), { ok: true });
  assert.equal(await status(id), "confirmed");
  const visitor = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const refused = await send("rpc/record_payment", { p_ref: "x", p_outcome: "paid", p_method: "card" }, "POST", visitor);
  assert.equal(refused.code, "42501");
});
