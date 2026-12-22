// Turns a backup file into SQL that puts every row back, ids included.
// It REPLACES everything in those tables. Restore only into a database with the same table structure as when the backup was taken.
// Run: node scripts/restore-sql.mjs backups/<file>.json > restore.sql, read it, then run it in the Supabase SQL editor.
import fs from "node:fs";

/** Parents before children, so references always point at a row that is already there. */
export const tables = ["business_settings", "locations", "location_hour_exceptions", "bag_sizes", "staff", "staff_locations", "message_templates", "bookings", "booking_bags", "custody_events", "incidents", "incident_photos", "customers", "customer_logins", "payments", "refunds", "messages", "events", "cash_counts", "rate_hits", "audit_logs"];
const withId = new Set(["locations", "bag_sizes", "message_templates", "booking_bags", "custody_events", "incidents", "incident_photos", "payments", "refunds", "messages", "events", "cash_counts", "audit_logs"]);

export function restoreSql(backup) {
  const present = tables.filter((t) => t in backup.tables); // a table the backed-up database didn't have is left alone
  // the history can't be emptied, so restore it only into a database that has none yet
  // refunds can't be emptied either, but a restore replaces them along with the payments they belong to
  // so is the custody history, replaced along with the bags it belongs to
  const guarded = [["refunds", "refunds_no_truncate"], ["custody_events", "custody_no_truncate"]];
  const refunds = (on) => guarded.map(([t, trigger]) => `do $$ begin if to_regclass('public.${t}') is not null then execute 'alter table public.${t} ${on ? "enable" : "disable"} trigger ${trigger}'; end if; end $$;`).join("\n");
  const lines = ["begin;", refunds(false), `truncate ${present.filter((t) => t !== "audit_logs").map((t) => `public.${t}`).join(", ")} restart identity cascade;`];
  for (const t of present) {
    const rows = backup.tables[t];
    if (!rows?.length) continue;
    const json = JSON.stringify(rows).replaceAll("'", "''");
    lines.push(`insert into public.${t} overriding system value select * from jsonb_populate_recordset(null::public.${t}, '${json}'::jsonb);`);
    if (withId.has(t)) lines.push(`select setval(pg_get_serial_sequence('public.${t}', 'id'), (select max(id) from public.${t}));`);
  }
  lines.push(refunds(true), "commit;");
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(restoreSql(JSON.parse(fs.readFileSync(process.argv[2], "utf8"))) + "\n");
