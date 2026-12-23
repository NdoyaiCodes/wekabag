import fs from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshDb } from "./db.mjs";

test("every migration applies to a fresh Postgres, in order", async () => {
  const db = await freshDb();
  const { rows } = await db.query(
    "select (select count(*) from pg_tables where schemaname = 'public')::int tables, (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity)::int open",
  );
  assert.ok(rows[0].tables >= 10);
  assert.equal(rows[0].open, 0, "every public table has row level security on");
  await db.close();
});

test("the public roles can run no database function", async () => {
  const db = await freshDb();
  const { rows } = await db.query(`
    select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))`);
  assert.deepEqual(rows.map((r) => r.proname), []);
  await db.close();
});

// The throwaway database runs as the owner, who can do anything; on Supabase the server runs as service_role.
test("the server can read every table, and the public roles can touch none", async () => {
  const db = await freshDb();
  const { rows } = await db.query(`
    select c.relname, has_table_privilege('service_role', c.oid, 'select') server,
           has_table_privilege('anon', c.oid, 'select,insert,update,delete,truncate,references,trigger')
           or has_table_privilege('authenticated', c.oid, 'select,insert,update,delete,truncate,references,trigger') public
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`);
  assert.deepEqual(rows.filter((r) => !r.server).map((r) => r.relname), [], "service_role can read");
  assert.deepEqual(rows.filter((r) => r.public).map((r) => r.relname), [], "anon and authenticated have no table rights");
  await db.close();
});

test("replaying the clean start once real use has begun deletes nothing", async () => {
  const db = await freshDb();
  await db.exec(`insert into public.locations (name, total_space, opens_at, closes_at, city, address, landmark, directions)
    values ('Second shop', 5, '07:00', '22:00', 'Nairobi', 'Road', 'Mark', 'Walk');
    insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total)
      select 'REAL0001', min(id), 'Real customer', '+254700000555', now(), now() + interval '2 hours', 'confirmed', 100 from public.locations;`);
  const count = async () => (await db.query("select (select count(*) from public.bookings)::int b, (select count(*) from public.locations)::int l")).rows[0];
  const before = await count();
  await db.exec(fs.readFileSync(new URL("../supabase/migrations/20261222010000_one_shop.sql", import.meta.url), "utf8"));
  assert.deepEqual(await count(), before);
  await db.close();
});
