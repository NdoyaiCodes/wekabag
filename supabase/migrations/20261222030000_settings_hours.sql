-- M2: business settings the rules read, holiday and special hours, a time zone per shop, and "closed for good".
begin;

-- One row of settings for the whole business. The booking rules read these instead of fixed numbers.
create table public.business_settings (
  id boolean primary key default true check (id),
  hold_minutes int not null default 10 check (hold_minutes between 5 and 60),          -- how long shelves are held while paying
  min_hours int not null default 1 check (min_hours between 1 and 24),                 -- shortest stay
  max_stay_days int not null default 7 check (max_stay_days between 1 and 30),         -- longest stay (D3: a week)
  max_advance_days int not null default 90 check (max_advance_days between 1 and 365)  -- how far ahead people can book
);
alter table public.business_settings enable row level security;
insert into public.business_settings default values;

-- shortcut: the time zone is used by the booking rules only; the screens still show Nairobi time. Add a picker if a shop opens elsewhere.
alter table public.locations add column time_zone text not null default 'Africa/Nairobi';

-- 'closed' now reads "temporarily unavailable"; 'inactive' is closed for good.
alter table public.locations drop constraint locations_status_check,
  add constraint locations_status_check check (status in ('draft', 'open', 'closed', 'inactive'));

-- A day with different hours, or closed: public holidays, stocktakes.
create table public.location_hour_exceptions (
  location_id smallint not null references public.locations (id) on delete cascade,
  day date not null,
  closed boolean not null default true,
  opens_at time,
  closes_at time,
  note text not null default '' check (length(note) <= 80),
  primary key (location_id, day),
  check (closed or (opens_at is not null and closes_at > opens_at))
);
alter table public.location_hour_exceptions enable row level security;

-- Is the shop open at this moment, in its own time zone? A special day replaces the weekly hours.
create function public.open_at(p_location int, p_at timestamptz) returns boolean
language sql stable set search_path = '' as $$
  select case
    when x.day is not null then not x.closed and t.local::time between x.opens_at and x.closes_at
    else not (extract(isodow from t.local)::int = any (l.closed_weekdays)) and t.local::time between l.opens_at and l.closes_at
  end
  from public.locations l
  cross join lateral (select p_at at time zone l.time_zone as local) t
  left join public.location_hour_exceptions x on x.location_id = l.id and x.day = t.local::date
  where l.id = p_location
$$;

create or replace function public.quote(p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.locations; cfg public.business_settings;
  v_count int; v_known int; v_hourly int; v_needed int; v_hours int; v_paid int;
begin
  select * into cfg from public.business_settings;
  select * into shop from public.locations where id = p_location;
  if not found or shop.status <> 'open' then return jsonb_build_object('error', 'bad_request'); end if;

  select coalesce(sum(b.value::int), 0), coalesce(sum(b.value::int) filter (where s.id is not null), 0),
         coalesce(sum(b.value::int * s.hourly_price), 0), coalesce(sum(b.value::int * s.space), 0)
    into v_count, v_known, v_hourly, v_needed
    from jsonb_each_text(p_bags) b
    left join public.bag_sizes s on s.id = b.key::int and s.location_id = p_location;

  if v_count < 1 or v_count > 10 or v_known <> v_count
     or exists (select 1 from jsonb_each_text(p_bags) b where b.value::int < 0) then
    return jsonb_build_object('error', 'bags');
  end if;
  if p_drop < now() - interval '5 minutes' then return jsonb_build_object('error', 'past'); end if;
  if p_pick <= p_drop then return jsonb_build_object('error', 'order'); end if;
  if p_drop > now() + make_interval(days => cfg.max_advance_days) or p_pick - p_drop > make_interval(days => cfg.max_stay_days) then
    return jsonb_build_object('error', 'too_far');
  end if;
  if not public.open_at(p_location, p_drop) or not public.open_at(p_location, p_pick) then
    return jsonb_build_object('error', 'closed');
  end if;

  v_hours := greatest(1, ceil(extract(epoch from (p_pick - p_drop)) / 3600)::int);
  if v_hours < cfg.min_hours then return jsonb_build_object('error', 'too_short'); end if;
  v_paid := public.charged_hours(v_hours, shop.day_hours);

  return jsonb_build_object(
    'hours', v_hours, 'charged', v_paid, 'total', v_hourly * v_paid,
    'left', public.shelves_left(p_location, p_drop, p_pick),
    'error', case when public.room_short(p_location, p_drop, p_pick, p_bags) then 'full' end);
end $$;

create or replace function public.extend_booking_core(p_booking uuid, p_pick timestamptz, p_save boolean, p_staff uuid default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  bk public.bookings; shop public.locations; v_total int; v_needed int; v_hourly int;
begin
  select l.* into shop from public.locations l join public.bookings b on b.location_id = l.id where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is null or bk.status not in ('confirmed', 'stored') then return jsonb_build_object('error', 'cannot_change'); end if;
  -- once the late charge has started, more time may not be used to escape it
  if now() > bk.pick_at + interval '1 hour' then return jsonb_build_object('error', 'too_late'); end if;
  if p_pick is null or p_pick <= bk.pick_at or p_pick <= now() then return jsonb_build_object('error', 'later'); end if;
  if p_pick - bk.drop_at > make_interval(days => (select max_stay_days from public.business_settings)) then
    return jsonb_build_object('error', 'too_far');
  end if;
  if not public.open_at(shop.id, p_pick) then return jsonb_build_object('error', 'closed'); end if;
  select sum(bb.hourly_price), sum(s.space) into v_hourly, v_needed
    from public.booking_bags bb join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = p_booking;
  if public.room_short(bk.location_id, greatest(bk.pick_at, now()), p_pick, public.bags_of(p_booking), p_booking) then
    return jsonb_build_object('error', 'full');
  end if;
  v_total := greatest(bk.total, v_hourly * public.charged_hours(ceil(extract(epoch from (p_pick - bk.drop_at)) / 3600)::int, bk.day_hours));
  if p_save then
    update public.bookings set pick_at = p_pick, total = v_total, late_read_at = null where id = p_booking;
    update public.payments set amount = (public.booking_owed(p_booking) ->> 'owed')::int
     where booking_id = p_booking and method = 'location' and status = 'pending' and (public.booking_owed(p_booking) ->> 'owed')::int > 0;
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'extended');
  end if;
  return jsonb_build_object('extra', v_total - bk.total, 'total', v_total);
end $$;

-- The hold length now comes from the settings.
create or replace function public.hold_from(p_source text, p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if p_source not in ('web', 'mobile') then perform public.need(p_staff, 'booking.walk_in', p_location); end if;
  r := public.hold_from_core(p_source, p_location, p_drop, p_pick, p_bags, p_name, p_phone, p_email, p_consent);
  if r ? 'id' then
    update public.bookings set hold_expires_at = now() + make_interval(mins => (select hold_minutes from public.business_settings))
    where id = (r ->> 'id')::uuid;
  end if;
  return r;
end $$;

create or replace function public.set_shop_status_core(p_location int, p_status text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if p_status not in ('open', 'closed', 'inactive') then return jsonb_build_object('error', 'bad_request'); end if;
  update public.locations set status = p_status where id = p_location;
  if not found then return jsonb_build_object('error', 'bad_request'); end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.save_settings(p_staff uuid, p_hold int, p_min_hours int, p_max_stay int, p_advance int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := (select to_jsonb(s) - 'id' from public.business_settings s);
begin
  perform public.need(p_staff, 'business.settings', null);
  if p_hold not between 5 and 60 or p_min_hours not between 1 and 24 or p_max_stay not between 1 and 30 or p_advance not between 1 and 365
     or p_min_hours > p_max_stay * 24 then
    return jsonb_build_object('error', 'settings');
  end if;
  update public.business_settings set hold_minutes = p_hold, min_hours = p_min_hours, max_stay_days = p_max_stay, max_advance_days = p_advance;
  perform public.audit(p_staff, 'business.settings', null, null, was, (select to_jsonb(s) - 'id' from public.business_settings s));
  return jsonb_build_object('ok', true);
end $$;

-- Closed all day, or open at other hours. Only today or later: the past stays as it was.
create function public.save_day(p_staff uuid, p_location int, p_day date, p_closed boolean, p_opens time, p_closes time, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := (select to_jsonb(x) from public.location_hour_exceptions x where location_id = p_location and day = p_day);
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  if p_day is null or p_day < (select (now() at time zone time_zone)::date from public.locations where id = p_location) then
    return jsonb_build_object('error', 'day');
  end if;
  if not p_closed and (p_opens is null or p_closes is null or p_closes <= p_opens) then return jsonb_build_object('error', 'hours'); end if;
  insert into public.location_hour_exceptions (location_id, day, closed, opens_at, closes_at, note)
  values (p_location, p_day, p_closed, case when not p_closed then p_opens end, case when not p_closed then p_closes end, left(coalesce(p_note, ''), 80))
  on conflict (location_id, day) do update set closed = excluded.closed, opens_at = excluded.opens_at, closes_at = excluded.closes_at, note = excluded.note;
  perform public.audit(p_staff, 'shop.day', p_location, p_day::text, was,
    (select to_jsonb(x) from public.location_hour_exceptions x where location_id = p_location and day = p_day));
  return jsonb_build_object('ok', true);
end $$;

create function public.remove_day(p_staff uuid, p_location int, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := (select to_jsonb(x) from public.location_hour_exceptions x where location_id = p_location and day = p_day);
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  delete from public.location_hour_exceptions where location_id = p_location and day = p_day;
  if was is not null then perform public.audit(p_staff, 'shop.day', p_location, p_day::text, was, null); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Bookings still to come that the shop's hours or status no longer fit: someone has to call these customers.
create function public.closure_conflicts(p_location int)
returns table (code text, customer_name text, phone text, drop_at timestamptz, pick_at timestamptz, status text)
language sql stable set search_path = '' as $$
  select b.code, b.customer_name, b.phone, b.drop_at, b.pick_at, b.status
  from public.bookings b join public.locations l on l.id = b.location_id
  where b.location_id = p_location and b.status in ('confirmed', 'stored') and b.pick_at > now()
    and (l.status = 'inactive'
      or (b.status = 'confirmed' and b.drop_at > now() and not public.open_at(p_location, b.drop_at))
      or not public.open_at(p_location, b.pick_at))
  order by least(b.drop_at, b.pick_at)
  limit 100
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
