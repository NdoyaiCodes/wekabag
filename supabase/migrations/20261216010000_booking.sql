-- M2: price, space and the 10-minute hold. Only the app server can call these.
begin;

create table public.rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index on public.rate_hits (key, at);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated, service_role;
grant select, insert, delete on public.rate_hits to service_role;

-- True if this key has used fewer than p_max tries in the window, and records the try.
create function public.allow_hit(p_key text, p_max int, p_window interval)
returns boolean language plpgsql set search_path = '' as $$
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(p_key));
  delete from public.rate_hits where key = p_key and at < now() - p_window;
  if (select count(*) from public.rate_hits where key = p_key) >= p_max then
    return false;
  end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end $$;

-- Price and space for a request. p_bags looks like {"1": 2, "3": 1} (bag size id: how many).
create function public.quote(p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.locations;
  v_count int; v_known int; v_daily int; v_needed int; v_days int; v_peak int;
  local_drop timestamp := p_drop at time zone 'Africa/Nairobi';
  local_pick timestamp := p_pick at time zone 'Africa/Nairobi';
begin
  select * into shop from public.locations where id = p_location;
  if not found then return jsonb_build_object('error', 'bad_request'); end if;

  select coalesce(sum(b.value::int), 0), coalesce(sum(b.value::int) filter (where s.id is not null), 0),
         coalesce(sum(b.value::int * s.daily_price), 0), coalesce(sum(b.value::int * s.space), 0)
    into v_count, v_known, v_daily, v_needed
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

  v_days := greatest(1, ceil(extract(epoch from (p_pick - p_drop)) / 86400)::int);

  -- The busiest moment during the requested time, counted from bookings that hold space.
  with active as (
    select bk.drop_at,
           case when bk.status = 'stored' then greatest(bk.pick_at, now()) else bk.pick_at end as end_at,
           (select coalesce(sum(s.space), 0) from public.booking_bags bb
              join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = bk.id) as space
      from public.bookings bk
     where bk.location_id = p_location
       and (bk.status = 'stored'
         or (bk.status = 'held' and bk.hold_expires_at > now())
         or (bk.status = 'confirmed' and not (
               now() > bk.drop_at + interval '2 hours'
               and exists (select 1 from public.payments p where p.booking_id = bk.id and p.method = 'location')
               and not exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid'))))
  ), points as (
    select p_drop as at
    union
    select drop_at from active where drop_at > p_drop and drop_at < p_pick
  )
  select coalesce(max((select coalesce(sum(a.space), 0) from active a
                        where a.drop_at <= pt.at and a.end_at > pt.at)), 0)
    into v_peak from points pt;

  return jsonb_build_object(
    'days', v_days, 'total', v_daily * v_days,
    'left', greatest(shop.total_space - v_peak, 0),
    'error', case when v_peak + v_needed > shop.total_space then 'full' end);
end $$;

-- Checks and reserves in one step. Locking the shop row means two people cannot both get the last space.
create function public.create_hold(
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

  insert into public.booking_bags (booking_id, bag_size_id, daily_price)
  select v_id, s.id, s.daily_price
    from jsonb_each_text(p_bags) b
    join public.bag_sizes s on s.id = b.key::int
   cross join lateral generate_series(1, b.value::int);

  return jsonb_build_object('id', v_id);
end $$;

revoke execute on function public.allow_hit(text, int, interval),
  public.quote(int, timestamptz, timestamptz, jsonb),
  public.create_hold(int, timestamptz, timestamptz, jsonb, text, text, text, boolean)
  from public, anon, authenticated;
grant execute on function public.allow_hit(text, int, interval),
  public.quote(int, timestamptz, timestamptz, jsonb),
  public.create_hold(int, timestamptz, timestamptz, jsonb, text, text, text, boolean)
  to service_role;

commit;
