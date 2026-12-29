-- Run only against the isolated wekabag-demo project after creating the six synthetic Auth users.
-- The existing preview-owner is admin one; this creates four staff and one additional admin.
begin;

insert into public.staff (user_id, name, role, active)
select u.id, x.name, x.role, true
  from (values
    ('preview-owner@wekabag-demo.test', 'Grace Wanjiku', 'owner'),
    ('demo-admin-2@wekabag-demo.test', 'David Omondi', 'owner'),
    ('demo-staff-1@wekabag-demo.test', 'Amina Hassan', 'staff'),
    ('demo-staff-2@wekabag-demo.test', 'Brian Kamau', 'staff'),
    ('demo-staff-3@wekabag-demo.test', 'Njeri Mwangi', 'staff'),
    ('demo-staff-4@wekabag-demo.test', 'Peter Otieno', 'staff')
  ) as x(email, name, role)
  join auth.users u on lower(u.email) = x.email
on conflict (user_id) do update set name = excluded.name, role = excluded.role, active = true;

do $$
declare
  v_run uuid;
  v_location smallint;
  v_started timestamptz := now();
  v_ends timestamptz := v_started + interval '48 hours';
  v_owners uuid[];
  v_staff uuid[];
  v_day date;
  v_id uuid;
  v_starts timestamptz;
  i integer;
begin
  select array_agg(user_id order by name) into v_owners from public.staff where role = 'owner' and active;
  select array_agg(user_id order by name) into v_staff from public.staff where role = 'staff' and active;
  if cardinality(v_owners) is distinct from 2 or cardinality(v_staff) is distinct from 4 then
    raise exception 'Demo setup expects exactly two active admins and four active staff; found % admins and % staff',
      coalesce(cardinality(v_owners), 0), coalesce(cardinality(v_staff), 0);
  end if;
  if exists (select 1 from public.demo_simulation_runs where status = 'running') then
    raise exception 'A demo simulation is already running; do not start a second one';
  end if;

  select id into v_location from public.locations where status = 'open' order by id limit 1;
  if v_location is null then raise exception 'Demo setup needs an open shop'; end if;
  insert into public.staff_locations (user_id, location_id)
    select unnest(v_staff), v_location on conflict do nothing;

  insert into public.demo_simulation_runs (started_at, booking_window_ends_at, ends_at)
  values (v_started, v_started + interval '44 hours', v_ends)
  returning id into v_run;

  for v_day in
    select generate_series(
      (v_started at time zone 'Africa/Nairobi')::date,
      (v_ends at time zone 'Africa/Nairobi')::date,
      interval '1 day'
    )::date
  loop
    for i in 1..4 loop
      v_starts := (v_day + case when i <= 2 then time '07:00' else time '14:00' end) at time zone 'Africa/Nairobi';
      insert into public.demo_shifts (simulation_run_id, staff_id, location_id, starts_at, ends_at)
      select v_run, v_staff[i], v_location, v_starts, v_starts + interval '8 hours'
       where v_starts < v_ends and v_starts + interval '8 hours' > v_started;
    end loop;
    for i in 1..2 loop
      v_starts := (v_day + case when i = 1 then time '09:00' else time '14:00' end) at time zone 'Africa/Nairobi';
      insert into public.demo_shifts (simulation_run_id, staff_id, location_id, starts_at, ends_at)
      select v_run, v_owners[i], v_location, v_starts, v_starts + interval '8 hours'
       where v_starts < v_ends and v_starts + interval '8 hours' > v_started;
    end loop;
  end loop;
end $$;

commit;
