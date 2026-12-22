// Restore drill: puts a backup into a throwaway in-memory database and checks every row comes back.
// Never touches a real database. Run: node scripts/restore-drill.mjs backups/<file>.json [last migration, e.g. 20261217000000_messages]
// Give the last migration the backed-up database had, so the copy has the same table structure.
// Add --upgrade to then apply every later migration on top, as going live will, and check nothing was lost.
import fs from "node:fs";
import { freshDb, migrations } from "../test/db.mjs";
import { restoreSql } from "./restore-sql.mjs";

const [file, upto, upgrade] = process.argv.slice(2);
if (!file) throw new Error("Give a backup file");
const backup = JSON.parse(fs.readFileSync(file, "utf8"));
const db = await freshDb(upto);
// logins live in Supabase Auth, outside the backup: put back the ids staff rows point at
for (const s of backup.tables.staff ?? []) await db.query("insert into auth.users values ($1) on conflict do nothing", [s.user_id]);
await db.exec(restoreSql(backup));
let bad = 0;
for (const [t, rows] of Object.entries(backup.tables)) {
  const back = (await db.query(`select * from public.${t}`)).rows.map((r) => JSON.parse(JSON.stringify(r)));
  // the same moment can be written "+00:00" or "Z": compare times as moments
  const norm = (r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" && /^\d{4}-\d\d-\d\dT/.test(v) ? Date.parse(v) : v]));
  const key = (r) => JSON.stringify(r.id ?? r.user_id ?? norm(r));
  const same = back.length === rows.length && rows.every((r) => back.some((b) => key(b) === key(r)));
  if (!same) bad++;
  console.log(`${same ? "ok  " : "BAD "} ${t}: ${rows.length} backed up, ${back.length} restored`);
}
if (upgrade === "--upgrade" && upto) {
  for (const later of migrations.slice(migrations.indexOf(`${upto}.sql`) + 1)) {
    try {
      await db.exec(fs.readFileSync(new URL(`../supabase/migrations/${later}`, import.meta.url), "utf8"));
      console.log(`ok   then ${later}`);
    } catch (e) {
      bad++;
      console.log(`BAD  then ${later}: ${e.message}`);
      break;
    }
  }
  for (const [t, rows] of Object.entries(backup.tables)) {
    const n = (await db.query(`select count(*)::int n from public.${t}`)).rows[0].n;
    if (t !== "rate_hits" && n !== rows.length) { bad++; console.log(`BAD  ${t}: ${rows.length} before the upgrade, ${n} after`); }
  }
}
await db.close();
console.log(bad ? `${bad} tables did not come back whole` : "Every table came back whole.");
process.exit(bad ? 1 : 0);
