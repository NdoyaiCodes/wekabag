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
    const run = (await db.query(`
      insert into public.demo_simulation_runs
        (started_at, booking_window_ends_at, ends_at, status, completed_at)
      values (now(), now() + interval '44 hours', now() + interval '48 hours', 'paused', now())
      returning id`)).rows[0].id;
    const simulated = (await db.query(`
      insert into public.bookings
        (code, location_id, customer_name, phone, drop_at, pick_at, status, total, demo, demo_simulation_run_id)
      select 'SIMULATED', min(id), 'Simulation Customer', '+254090000001', now() + interval '1 hour',
             now() + interval '2 hours', 'confirmed', 100, true, $1
        from public.locations
      returning id`, [run])).rows[0].id;
    await db.exec(seed);
    assert.equal((await db.query("select id from public.bookings where id = $1", [simulated])).rows.length, 1);
    await db.exec(remove);
    const afterRemove = await summary();
    assert.equal(afterRemove.bookings, 1);
    assert.equal((await db.query("select id from public.bookings where id = $1", [simulated])).rows.length, 1);
    assert.equal((await db.query("select status from public.demo_simulation_runs where id = $1", [run])).rows[0].status, "paused");
  } finally {
    await db.close();
  }
});

test("the 48-hour preview simulation creates 90 bookings, advances custody, and pauses", async () => {
  const db = await freshDb();
  try {
    const owner = "00000000-0000-4000-8000-00000000000a";
    const admin = "00000000-0000-4000-8000-00000000000b";
    const staff = [
      "00000000-0000-4000-8000-00000000000c",
      "00000000-0000-4000-8000-00000000000d",
      "00000000-0000-4000-8000-00000000000e",
      "00000000-0000-4000-8000-00000000000f",
    ];
    await db.query(
      `insert into auth.users values ($1), ($2), ($3), ($4), ($5), ($6)`,
      [owner, admin, ...staff],
    );
    await db.query(`
      insert into public.staff (user_id, name, role) values
        ($1, 'Admin One', 'owner'), ($2, 'Admin Two', 'owner'),
        ($3, 'Staff One', 'staff'), ($4, 'Staff Two', 'staff'),
        ($5, 'Staff Three', 'staff'), ($6, 'Staff Four', 'staff')`,
      [owner, admin, ...staff],
    );
    const location = (await db.query("select id from public.locations order by id limit 1")).rows[0].id;
    await db.query(
      `insert into public.staff_locations (user_id, location_id)
       select unnest($1::uuid[]), $2`,
      [staff, location],
    );
    const run = (await db.query(`
      insert into public.demo_simulation_runs
        (started_at, booking_window_ends_at, ends_at)
      values (now() - interval '44 hours', now() - interval '1 minute', now() + interval '4 hours')
      returning id`)).rows[0].id;
    await db.query(`
      insert into public.demo_shifts (simulation_run_id, staff_id, location_id, starts_at, ends_at)
      select $1, unnest($2::uuid[]), $3, now() - interval '1 hour', now() + interval '8 hours'`,
      [run, staff, location],
    );

    for (let i = 0; i < 30; i++) await db.query("select public.demo_simulator_tick()");
    const summary = (await db.query(`
      select r.created_bookings, r.target_bookings,
             count(b.id)::int bookings,
             bool_and(b.demo) all_demo
        from public.demo_simulation_runs r
        left join public.bookings b on b.demo_simulation_run_id = r.id
       where r.id = $1
       group by r.id`, [run])).rows[0];
    assert.deepEqual(summary, { created_bookings: 90, target_bookings: 90, bookings: 90, all_demo: true });

    const booking = (await db.query(`
      update public.bookings set drop_at = now() - interval '1 minute', pick_at = now() + interval '1 hour'
       where id = (select id from public.bookings where demo_simulation_run_id = $1 order by created_at limit 1)
       returning id`, [run])).rows[0].id;
    await db.query("select public.demo_simulator_tick()");
    assert.equal((await db.query("select status from public.bookings where id = $1", [booking])).rows[0].status, "stored");

    await db.query("update public.bookings set pick_at = now() - interval '1 minute' where id = $1", [booking]);
    await db.query("select public.demo_simulator_tick()");
    assert.equal((await db.query("select status from public.bookings where id = $1", [booking])).rows[0].status, "collected");
    assert.equal((await db.query("select count(*)::int n from public.custody_events where booking_id = $1", [booking])).rows[0].n, 2);

    await db.query("update public.demo_simulation_runs set ends_at = now() - interval '1 second' where id = $1", [run]);
    await db.query("select public.demo_simulator_tick()");
    const paused = (await db.query("select status, created_bookings from public.demo_simulation_runs where id = $1", [run])).rows[0];
    assert.deepEqual(paused, { status: "paused", created_bookings: 90 });
    await db.exec(fs.readFileSync(new URL("../supabase/demo/remove.sql", import.meta.url), "utf8"));
    assert.equal((await db.query("select count(*)::int n from public.bookings where demo_simulation_run_id = $1", [run])).rows[0].n, 90);
  } finally {
    await db.close();
  }
});

test("the setup script assigns four staff and two admins to the 48-hour roster", async () => {
  const db = await freshDb();
  try {
    const accounts = [
      ["00000000-0000-4000-8000-00000000000a", "preview-owner@wekabag-demo.test"],
      ["00000000-0000-4000-8000-00000000000b", "demo-admin-2@wekabag-demo.test"],
      ["00000000-0000-4000-8000-00000000000c", "demo-staff-1@wekabag-demo.test"],
      ["00000000-0000-4000-8000-00000000000d", "demo-staff-2@wekabag-demo.test"],
      ["00000000-0000-4000-8000-00000000000e", "demo-staff-3@wekabag-demo.test"],
      ["00000000-0000-4000-8000-00000000000f", "demo-staff-4@wekabag-demo.test"],
    ];
    await db.exec("alter table auth.users add column email text");
    for (const [id, email] of accounts) await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
    const setup = fs.readFileSync(new URL("../supabase/demo/start-48-hour-simulation.sql", import.meta.url), "utf8");
    await db.exec(setup);

    const counts = (await db.query(`
      select count(*) filter (where role = 'owner')::int admins,
             count(*) filter (where role = 'staff')::int staff
        from public.staff`)).rows[0];
    assert.deepEqual(counts, { admins: 2, staff: 4 });
    const run = (await db.query(`
      select id, extract(epoch from (ends_at - started_at))::int duration
        from public.demo_simulation_runs`)).rows[0];
    assert.equal(run.duration, 48 * 60 * 60);
    const roster = (await db.query(`
      select count(*)::int shifts, count(distinct staff_id)::int team
        from public.demo_shifts where simulation_run_id = $1`, [run.id])).rows[0];
    assert.ok(roster.shifts >= 12);
    assert.equal(roster.team, 6);
  } finally {
    await db.close();
  }
});
