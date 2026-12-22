// Copies every Wekabag table from the database in .env.local into one JSON file. Prints only row counts.
// Run before any risky change: npm run backup
// shortcut: data only, no table structure; the paid Supabase plan's daily backups are the full safety net once live
import fs from "node:fs";
import { tables } from "./restore-sql.mjs";

const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SECRET_KEY are needed");
const out = { taken_at: new Date().toISOString(), from: new URL(url).host, tables: {} };
for (const t of tables) {
  const rows = [];
  let missing = false;
  for (let from = 0; ; from += 1000) {
    const res = await fetch(`${url}/rest/v1/${t}?select=*`, {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Range: `${from}-${from + 999}` },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.status === 404) { missing = true; break; } // table not created on this database yet
    if (!res.ok) throw new Error(`${t}: ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) break;
  }
  if (missing) continue;
  out.tables[t] = rows;
  console.log(t, rows.length);
}
fs.mkdirSync("backups", { recursive: true });
const file = `backups/backup-${out.taken_at.replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(file, JSON.stringify(out), { mode: 0o600 });
console.log("saved", file);
