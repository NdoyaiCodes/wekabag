// A throwaway Postgres in memory with the Wekabag migrations applied. Never touches the live database.
import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const dir = new URL("../supabase/migrations/", import.meta.url);
export const migrations = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

/** A fresh database with every migration applied, or only those up to and including `upto` (a file name without .sql). */
export async function freshDb(upto) {
  const db = new PGlite();
  // what Supabase provides before any migration runs
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
  `);
  for (const file of migrations) {
    try {
      await db.exec(fs.readFileSync(new URL(file, dir), "utf8"));
    } catch (e) {
      throw new Error(`${file}: ${e.message}`);
    }
    if (upto && file === `${upto}.sql`) break;
  }
  return db;
}
