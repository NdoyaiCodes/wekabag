import { test } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";
import { restoreSql, tables } from "../scripts/restore-sql.mjs";

test("a backup restores into an empty database with the same rows and ids", async () => {
  const source = await freshDb();
  const staff = "00000000-0000-4000-8000-000000000001";
  await source.exec(`
    insert into auth.users values ('${staff}');
    insert into public.staff (user_id, name, role) values ('${staff}', 'Joy', 'owner');
    insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
      select 'AB12CD34', (select min(id) from public.locations), 'Amina K.', '+254000003000', now(), now() + interval '2 hours', 'confirmed', 100;
    insert into public.booking_bags (booking_id, bag_size_id, hourly_price) select b.id, (select min(id) from public.bag_sizes), 50 from public.bookings b;
    insert into public.payments (booking_id, amount, method, status, provider_ref) select id, 100, 'online', 'paid', 'ref-1' from public.bookings;
    insert into public.events (booking_id, action) select id, 'payment_paid' from public.bookings;
    insert into public.refunds (payment_id, booking_id, amount, method, reference) select id, booking_id, 40, 'mpesa', 'QX12AB34' from public.payments;
    update public.locations set directions = 'It''s on the right.';
    select public.set_staff_shops('${staff}', '${staff}', array[1]); -- an owner can't be given shops: returns false, no row
    insert into public.staff_locations select '${staff}', min(id) from public.locations;
    select public.audit('${staff}', 'shop.settings', null, null, null, '{"a":1}');
  `);
  const backup = { tables: {} };
  for (const t of tables) backup.tables[t] = (await source.query(`select * from public.${t}`)).rows.map((r) => JSON.parse(JSON.stringify(r)));

  const target = await freshDb();
  await target.exec(`insert into auth.users values ('${staff}');`); // logins live in Supabase Auth, outside the backup
  await target.exec(restoreSql(backup));
  for (const t of tables) {
    const rows = (await target.query(`select * from public.${t}`)).rows.map((r) => JSON.parse(JSON.stringify(r)));
    assert.deepEqual(rows, backup.tables[t], t);
  }
  // new rows after a restore don't collide with restored ids
  await target.exec("insert into public.events (action) values ('checked_in')");
  await source.close(); await target.close();
});
