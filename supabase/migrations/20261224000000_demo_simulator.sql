-- Deploy Preview only: a bounded stream of demo bookings and a visible team roster.
begin;

create table public.demo_simulation_runs (
  id uuid primary key default gen_random_uuid(),
  started_at timestamptz not null,
  booking_window_ends_at timestamptz not null,
  ends_at timestamptz not null,
  target_bookings integer not null default 90 check (target_bookings = 90),
  created_bookings integer not null default 0 check (created_bookings between 0 and target_bookings),
  status text not null default 'running' check (status in ('running', 'paused')),
  completed_at timestamptz,
  check (booking_window_ends_at > started_at),
  check (ends_at > booking_window_ends_at)
);
create unique index demo_simulation_one_running on public.demo_simulation_runs (status) where status = 'running';
alter table public.bookings add column demo_simulation_run_id uuid
  references public.demo_simulation_runs (id) on delete set null;

create table public.demo_shifts (
  id bigint generated always as identity primary key,
  simulation_run_id uuid not null references public.demo_simulation_runs (id) on delete cascade,
  staff_id uuid not null references public.staff (user_id) on delete cascade,
  location_id smallint not null references public.locations (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  check (ends_at > starts_at)
);
create index demo_shifts_roster on public.demo_shifts (simulation_run_id, starts_at, ends_at);

alter table public.demo_simulation_runs enable row level security;
alter table public.demo_shifts enable row level security;
revoke all on public.demo_simulation_runs, public.demo_shifts from anon, authenticated, service_role;
grant select on public.demo_simulation_runs, public.demo_shifts to service_role;

create function public.demo_simulator_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  run public.demo_simulation_runs;
  v_now timestamptz := now();
  v_location smallint;
  v_target integer;
  v_created integer := 0;
  v_arrivals integer := 0;
  v_pickups integer := 0;
  v_seq integer;
  v_step integer;
  v_size smallint;
  v_hours integer;
  v_drop timestamptz;
  v_pick timestamptz;
  v_candidate timestamptz;
  v_booking uuid;
  v_ref text;
  v_source text;
  v_method text;
  v_name text;
  v_phone text;
  v_staff uuid;
  v_tags jsonb;
  v_shelves jsonb;
  v_bags bigint[];
  v_count integer;
  v_result jsonb;
  v_names text[] := array[
    'Amina Hassan', 'Brian Kamau', 'Njeri Mwangi', 'Peter Otieno', 'Leila Wanjiku',
    'Joseph Kiprop', 'Sofia Achieng', 'David Omondi', 'Ruth Chebet', 'Ali Juma'
  ];
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('wekabag-demo-simulator'));
  select * into run from public.demo_simulation_runs
   where status = 'running' order by started_at desc limit 1 for update;
  if not found then return jsonb_build_object('status', 'inactive'); end if;

  if v_now >= run.ends_at then
    update public.demo_simulation_runs set status = 'paused', completed_at = v_now where id = run.id;
    return jsonb_build_object('status', 'paused', 'created', run.created_bookings, 'target', run.target_bookings);
  end if;

  select id into v_location from public.locations where status = 'open' order by id limit 1;
  if v_location is null then
    raise exception 'Demo simulation needs an open shop';
  end if;

  v_target := least(
    run.target_bookings,
    floor(greatest(extract(epoch from (least(v_now, run.booking_window_ends_at) - run.started_at)), 0)
      * run.target_bookings / extract(epoch from (run.booking_window_ends_at - run.started_at)))::integer
  );

  while run.created_bookings < v_target and v_created < 3 loop
    v_seq := run.created_bookings + 1;
    v_source := case when random() < 0.5 then 'web' else 'mobile' end;
    v_method := case when random() < 0.6 then 'card' else 'mpesa' end;
    v_name := v_names[1 + floor(random() * array_length(v_names, 1))::integer];
    v_phone := '+2540' || lpad((90000000 + v_seq)::text, 8, '0');
    v_hours := 2 + floor(random() * 3)::integer;
    v_candidate := date_trunc('minute', v_now + interval '30 minutes');
    v_candidate := v_candidate
      + ((15 - extract(minute from v_candidate)::integer % 15) % 15) * interval '1 minute';
    v_size := null;

    for v_step in 0..288 loop
      v_drop := v_candidate + v_step * interval '15 minutes';
      v_pick := v_drop + v_hours * interval '1 hour';
      if public.open_at(v_location, v_drop) and public.open_at(v_location, v_pick) then
        select s.id into v_size
          from public.bag_sizes s
         where s.location_id = v_location and s.shelves > public.shelf_peak(s.location_id, s.id, v_drop, v_pick)
         order by random() limit 1;
        if v_size is not null then exit; end if;
      end if;
    end loop;
    if v_size is null then exit; end if;

    v_result := public.hold_from(
      v_source, v_location, v_drop, v_pick, jsonb_build_object(v_size::text, 1),
      v_name, v_phone, null, false
    );
    if not (v_result ? 'id') then exit; end if;
    v_booking := (v_result ->> 'id')::uuid;

    update public.bookings
       set demo = true, demo_simulation_run_id = run.id
     where id = v_booking;

    if random() < 0.6 then
      select code into v_ref from public.bookings where id = v_booking;
      v_ref := 'DEMO-' || v_ref;
      insert into public.payments (booking_id, amount, method, status, provider_ref)
      select id, total, v_method, 'pending', v_ref from public.bookings where id = v_booking;
      if public.record_payment(v_ref, 'paid', v_method) <> 'paid' then
        raise exception 'Demo payment did not settle for booking %', v_booking;
      end if;
    else
      v_result := public.confirm_at_location(v_booking);
      if v_result ->> 'ok' is distinct from 'true' then
        raise exception 'Demo booking could not be confirmed: %', v_result;
      end if;
    end if;

    update public.demo_simulation_runs
       set created_bookings = created_bookings + 1
     where id = run.id
     returning created_bookings into run.created_bookings;
    v_created := v_created + 1;
  end loop;

  for v_booking in
    select b.id
      from public.bookings b
     where b.demo_simulation_run_id = run.id and b.status = 'confirmed' and b.drop_at <= v_now
     order by b.drop_at limit 10
  loop
    select sh.staff_id into v_staff
      from public.demo_shifts sh join public.staff s on s.user_id = sh.staff_id
     where sh.simulation_run_id = run.id and sh.location_id = v_location
       and sh.starts_at <= (select drop_at from public.bookings where id = v_booking)
       and sh.ends_at > (select drop_at from public.bookings where id = v_booking)
       and s.role = 'staff' and s.active
     order by random() limit 1;
    if v_staff is null then
      select s.user_id into v_staff from public.staff s
        join public.staff_locations sl on sl.user_id = s.user_id
       where sl.location_id = v_location and s.role = 'staff' and s.active
       order by random() limit 1;
    end if;
    if v_staff is null then continue; end if;

    if (public.booking_owed(v_booking) ->> 'owed')::integer > 0 then
      v_result := public.take_payment_core(v_booking, v_staff, (public.booking_owed(v_booking) ->> 'owed')::integer);
      if v_result ->> 'ok' is distinct from 'true' then continue; end if;
    end if;

    select jsonb_object_agg(bb.id::text, ('D' || bb.id::text)),
           jsonb_object_agg(bb.id::text, bb.bag_size_id::text),
           count(*)::integer
      into v_tags, v_shelves, v_count
      from public.booking_bags bb where bb.booking_id = v_booking;
    v_result := public.check_in_core(v_booking, v_staff, v_tags, v_shelves, v_count);
    if v_result ->> 'ok' = 'true' then v_arrivals := v_arrivals + 1; end if;
  end loop;

  for v_booking in
    select b.id
      from public.bookings b
     where b.demo_simulation_run_id = run.id and b.status = 'stored' and b.pick_at <= v_now
     order by b.pick_at limit 10
  loop
    select sh.staff_id into v_staff
      from public.demo_shifts sh join public.staff s on s.user_id = sh.staff_id
     where sh.simulation_run_id = run.id and sh.location_id = v_location
       and sh.starts_at <= (select pick_at from public.bookings where id = v_booking)
       and sh.ends_at > (select pick_at from public.bookings where id = v_booking)
       and s.role = 'staff' and s.active
     order by random() limit 1;
    if v_staff is null then
      select s.user_id into v_staff from public.staff s
        join public.staff_locations sl on sl.user_id = s.user_id
       where sl.location_id = v_location and s.role = 'staff' and s.active
       order by random() limit 1;
    end if;
    if v_staff is null then continue; end if;

    if (public.booking_owed(v_booking) ->> 'owed')::integer > 0 then
      v_result := public.take_payment_core(v_booking, v_staff, (public.booking_owed(v_booking) ->> 'owed')::integer);
      if v_result ->> 'ok' is distinct from 'true' then continue; end if;
    end if;
    select array_agg(id order by id) into v_bags
      from public.booking_bags where booking_id = v_booking and status = 'stored';
    v_result := public.release_bags_core(v_booking, v_staff, v_bags, 'ticket_qr', 'Demo simulation pickup');
    if v_result ->> 'ok' = 'true' then v_pickups := v_pickups + 1; end if;
  end loop;

  select created_bookings into run.created_bookings
    from public.demo_simulation_runs where id = run.id;
  return jsonb_build_object(
    'status', 'running', 'created', run.created_bookings, 'target', run.target_bookings,
    'arrivals', v_arrivals, 'pickups', v_pickups
  );
end $$;

revoke execute on function public.demo_simulator_tick() from public, anon, authenticated;
grant execute on function public.demo_simulator_tick() to service_role;

commit;
