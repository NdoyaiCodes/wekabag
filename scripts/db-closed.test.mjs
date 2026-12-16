// Proves visitors cannot read any table, and the server can. Run: npm run check:db
import { test } from "node:test";
import assert from "node:assert/strict";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const tables = ["locations", "bag_sizes", "staff", "bookings", "booking_bags", "payments", "messages", "events", "rate_hits"];
const read = (table, key) => fetch(`${url}/rest/v1/${table}?select=*&limit=5`, { headers: { apikey: key } });

for (const table of tables) {
  test(`${table}: closed to visitors, open to the server`, async () => {
    const visitor = await read(table, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
    assert.equal((await visitor.json()).code, "42501", "visitor must be refused");
    assert.equal((await read(table, process.env.SUPABASE_SECRET_KEY)).status, 200);
  });
}

test("demo data is there", async () => {
  const sizes = await (await read("bag_sizes", process.env.SUPABASE_SECRET_KEY)).json();
  assert.equal(sizes.length, 3);
});
