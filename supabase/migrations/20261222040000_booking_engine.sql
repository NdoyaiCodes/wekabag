-- M3: one guard for every booking status change, an exception state, double-submit protection,
-- the terms each customer accepted, every started hour charged with no daily cap, and 15 minutes' grace at pick-up.
begin;

-- Something went wrong and a person must decide: a late payment, a mix-up at the counter. Set and cleared by owners (M4).
alter table public.bookings drop constraint bookings_status_check,
  add constraint bookings_status_check check (status in ('held', 'confirmed', 'stored', 'collected', 'expired', 'cancelled', 'no_show', 'exception'));

-- The only status changes allowed. Every function, and any hand edit, goes through this.
create function public.guard_booking_status() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status and not (old.status, new.status) in (
    ('held', 'confirmed'), ('held', 'expired'), ('held', 'cancelled'),
    ('expired', 'confirmed'),                       -- paid after the hold ended, and the shelves were still free
    ('confirmed', 'stored'), ('confirmed', 'cancelled'), ('confirmed', 'no_show'),
    ('no_show', 'confirmed'),                       -- turned up after all
    ('stored', 'collected'),
    ('held', 'exception'), ('expired', 'exception'), ('confirmed', 'exception'), ('stored', 'exception'), ('no_show', 'exception'),
    ('exception', 'confirmed'), ('exception', 'stored'), ('exception', 'collected'), ('exception', 'cancelled')
  ) then
    raise exception 'booking % can''t go from % to %', old.code, old.status, new.status using errcode = '23514';
  end if;
  return new;
end $$;
create trigger booking_status_guard before update of status on public.bookings
  for each row execute function public.guard_booking_status();

-- The same form sent twice makes one booking.
alter table public.bookings add column request_key text unique check (length(request_key) <= 64),
  -- which terms the customer accepted, and when (G8). Prices are already kept per bag.
  add column terms_version text check (length(terms_version) <= 40),
  add column terms_accepted_at timestamptz;

create or replace function public.hold_from(p_source text, p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean, p_staff uuid default null,
  p_key text default null, p_terms text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_id uuid;
begin
  if p_source not in ('web', 'mobile') then perform public.need(p_staff, 'booking.walk_in', p_location); end if;
  if p_key is not null then
    perform pg_advisory_xact_lock(hashtext('hold:' || p_key)); -- a second copy waits, then finds the first
    select id into v_id from public.bookings where request_key = p_key;
    if found then return jsonb_build_object('id', v_id); end if;
  end if;
  r := public.hold_from_core(p_source, p_location, p_drop, p_pick, p_bags, p_name, p_phone, p_email, p_consent);
  if r ? 'id' then
    update public.bookings set hold_expires_at = now() + make_interval(mins => (select hold_minutes from public.business_settings)),
      request_key = p_key, terms_version = p_terms, terms_accepted_at = case when p_terms is not null then now() end
    where id = (r ->> 'id')::uuid;
  end if;
  return r;
end $$;
drop function public.hold_from(text, int, timestamptz, timestamptz, jsonb, text, text, text, boolean, uuid);

-- D5: no daily cap. Every started hour is charged, so this now returns the hours as they are.
-- shortcut: day_hours stays in the tables unused; drop it once nothing reads it
create or replace function public.charged_hours(p_hours int, p_day int) returns int
language sql immutable set search_path = '' as $$ select p_hours $$;

-- D3: 15 minutes' grace after the pick-up time, then every started hour at the normal price.
create or replace function public.booking_owed(p_booking uuid)
returns jsonb language sql set search_path = '' as $$
  with b as (select * from public.bookings where id = p_booking),
  late as (
    select case when b.status = 'stored' and now() > b.pick_at + interval '15 minutes'
                then ceil(extract(epoch from (now() - b.pick_at)) / 3600)::int else 0 end as hours
      from b
  ), fee as (
    select late.hours * coalesce((select sum(hourly_price) from public.booking_bags where booking_id = p_booking), 0)::int as late
      from late
  )
  select jsonb_build_object(
    'late', fee.late,
    'owed', case when b.status in ('held', 'confirmed', 'stored') then
      greatest(b.total + fee.late - coalesce((select sum(amount) from public.payments
        where booking_id = p_booking and status = 'paid'), 0)::int, 0) else 0 end)
    from b, fee
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like '%\_core' loop
    execute format('revoke execute on function %s from service_role', f);
  end loop;
end $$;

commit;
