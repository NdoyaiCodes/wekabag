import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

test("the 60-day demo seed covers its date range and can be refreshed or removed", async () => {
  const db = await freshDb();
  try {
    const seed = fs.readFileSync(new URL("../supabase/demo/last-60-days.sql", import.meta.url), "utf8");
    const remove = fs.readFileSync(new URL("../supabase/demo/remove.sql", import.meta.url), "utf8");
    const dates = (await db.query(`
      select ((now() at time zone 'Africa/Nairobi')::date - 59)::text first_day,
             ((now() at time zone 'Africa/Nairobi')::date + 7)::text last_day`)).rows[0];
    const summary = async () => (await db.query(`
      select min((drop_at at time zone 'Africa/Nairobi')::date)::text first_day,
             max((drop_at at time zone 'Africa/Nairobi')::date)::text last_day,
             count(*)::int bookings,
             count(*) filter (where status = 'stored')::int stored,
             count(*) filter (where status = 'collected')::int collected,
             (select count(*)::int from public.payments p join public.bookings b on b.id = p.booking_id where b.demo) payments,
             (select count(*)::int from public.messages m where m.demo) messages
        from public.bookings where demo`)).rows[0];

    await db.exec(seed);
    const first = await summary();
    assert.equal(first.first_day, dates.first_day);
    assert.equal(first.last_day, dates.last_day);
    assert.ok(first.bookings > 100);
    assert.ok(first.stored > 0);
    assert.ok(first.collected > 0);
    assert.ok(first.payments > 0);
    assert.ok(first.messages > 0);

    await db.exec(seed);
    assert.deepEqual(await summary(), first);
    await db.exec(remove);
    assert.deepEqual(await summary(), {
      first_day: null, last_day: null, bookings: 0, stored: 0, collected: 0, payments: 0, messages: 0,
    });
  } finally {
    await db.close();
  }
});
