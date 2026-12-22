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
