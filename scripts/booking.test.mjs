// Booking rules against the test Supabase project in .env.test (never the live one). Run: npm run check:db
// shortcut: uses the real dev database and leaves expired rows behind; move to a throwaway database if that gets noisy
import { test, after } from "node:test";
import assert from "node:assert/strict";

const url = process.env.SUPABASE_URL;
const headers = { apikey: process.env.SUPABASE_SECRET_KEY, "Content-Type": "application/json" };
const rpc = async (name, body, key) => {
  const res = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: "POST", headers: key ? { ...headers, apikey: key } : headers, body: JSON.stringify(body),
  });
  return res.json();
};
const get = async (path) => (await fetch(`${url}/rest/v1/${path}`, { headers })).json();

const day = new Date(Date.now() + 80 * 864e5).toISOString().slice(0, 10);
const times = { p_location: 1, p_drop: `${day}T09:00+03:00`, p_pick: `${day}T18:00+03:00` };
const sizes = Object.fromEntries((await get("bag_sizes?location_id=eq.1&select=id,name")).map((s) => [s.name, s.id]));
const made = [];
const hold = async (bags, phone) => {
  const r = await rpc("create_hold", { ...times, p_bags: bags, p_name: "TEST", p_phone: phone, p_email: "", p_consent: false });
  if (r.id) made.push(r.id);
  return r;
};

after(async () => {
  for (const id of made)
    await fetch(`${url}/rest/v1/bookings?id=eq.${id}`, { method: "PATCH", headers, body: JSON.stringify({ status: "expired" }) });
});

test("visitors cannot call the booking functions", async () => {
  const r = await rpc("quote", { ...times, p_bags: {} }, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
  assert.equal(r.code, "42501");
});

test("price is per started hour", async () => {
  const bags = { [sizes.Small]: 2, [sizes.Large]: 1 };
  assert.equal((await rpc("quote", { ...times, p_bags: bags })).total, 9 * 220);
  const later = new Date(Date.parse(times.p_drop) + 9.1 * 36e5).toISOString();
  assert.equal((await rpc("quote", { ...times, p_pick: later, p_bags: bags })).total, 10 * 220);
});

test("impossible requests are refused", async () => {
  const bags = { [sizes.Small]: 1 };
  const bad = async (change) => (await rpc("quote", { ...times, p_bags: bags, ...change })).error;
  assert.equal(await bad({ p_pick: times.p_drop }), "order");
  assert.equal(await bad({ p_drop: "2020-01-01T09:00+03:00" }), "past");
  assert.equal(await bad({ p_drop: `${day}T03:00+03:00` }), "closed");
  assert.equal(await bad({ p_bags: {} }), "bags");
  assert.equal(await bad({ p_bags: { 999: 1 } }), "bags");
});

test("two people cannot both get the last space", async () => {
  const ten = { [sizes.Large]: 10 }; // 20 of 40 spaces
  assert.ok((await hold(ten, "+254700000001")).id);
  const race = await Promise.all([hold(ten, "+254700000002"), hold(ten, "+254700000003")]);
  assert.equal(race.filter((r) => r.id).length, 1);
  assert.equal(race.find((r) => !r.id).error, "full");
});
