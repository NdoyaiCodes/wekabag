-- Storage is charged by the hour: every started hour counts, at least one.
-- Run this just before publishing: the older website reads the old column name.
begin;

alter table public.bag_sizes rename column daily_price to hourly_price;
alter table public.booking_bags rename column daily_price to hourly_price;

-- hourly prices bring in about twice as much a day, so the daily goals follow
update public.locations set daily_goal = daily_goal * 2;
update public.bag_sizes set hourly_price = case name when 'Small' then 50 when 'Medium' then 80 else 120 end;
-- late charges multiply this figure by hours, so a day price must not stay behind; totals already agreed are untouched
update public.booking_bags b set hourly_price = s.hourly_price from public.bag_sizes s where s.id = b.bag_size_id;

create or replace function public.quote(p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.locations;
  v_count int; v_known int; v_hourly int; v_needed int; v_hours int; v_peak int;
  local_drop timestamp := p_drop at time zone 'Africa/Nairobi';
  local_pick timestamp := p_pick at time zone 'Africa/Nairobi';
begin
  select * into shop from public.locations where id = p_location;
  if not found then return jsonb_build_object('error', 'bad_request'); end if;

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
  if p_drop > now() + interval '90 days' or p_pick - p_drop > interval '30 days' then
    return jsonb_build_object('error', 'too_far');
  end if;
  if local_drop::time < shop.opens_at or local_drop::time > shop.closes_at
     or local_pick::time < shop.opens_at or local_pick::time > shop.closes_at
     or extract(isodow from local_drop)::int = any (shop.closed_weekdays)
     or extract(isodow from local_pick)::int = any (shop.closed_weekdays) then
    return jsonb_build_object('error', 'closed');
  end if;

  v_hours := greatest(1, ceil(extract(epoch from (p_pick - p_drop)) / 3600)::int);
  v_peak := public.space_peak(p_location, p_drop, p_pick);

  return jsonb_build_object(
    'hours', v_hours, 'total', v_hourly * v_hours,
    'left', greatest(shop.total_space - v_peak, 0),
    'error', case when v_peak + v_needed > shop.total_space then 'full' end);
end $$;

create or replace function public.create_hold(
  p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean)
returns jsonb language plpgsql set search_path = '' as $$
declare
  q jsonb; v_id uuid;
begin
  perform 1 from public.locations where id = p_location for update;

  if (select count(*) from public.bookings
       where phone = p_phone and status = 'held' and hold_expires_at > now()) >= 2 then
    return jsonb_build_object('error', 'too_many_holds');
  end if;

  q := public.quote(p_location, p_drop, p_pick, p_bags);
  if q ->> 'error' is not null then return q; end if;

  insert into public.bookings (code, location_id, customer_name, phone, email, drop_at, pick_at,
                               total, hold_expires_at, message_consent)
  values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), p_location, p_name, p_phone,
          nullif(p_email, ''), p_drop, p_pick, (q ->> 'total')::int, now() + interval '10 minutes', p_consent)
  returning id into v_id;

  insert into public.booking_bags (booking_id, bag_size_id, hourly_price)
  select v_id, s.id, s.hourly_price
    from jsonb_each_text(p_bags) b
    join public.bag_sizes s on s.id = b.key::int
   cross join lateral generate_series(1, b.value::int);

  return jsonb_build_object('id', v_id);
end $$;

-- What this booking still owes right now, including late hours.
create or replace function public.booking_owed(p_booking uuid)
returns jsonb language sql set search_path = '' as $$
  with b as (select * from public.bookings where id = p_booking),
  late as (
    -- more than 1 hour late adds one hour for every started hour
    select case when b.status = 'stored' and now() > b.pick_at + interval '1 hour'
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

commit;
