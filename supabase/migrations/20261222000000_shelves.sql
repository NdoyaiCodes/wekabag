-- Each bag size has its own shelves: 25 small, 18 medium and 10 large at the first shop.
-- A bag uses its own size's shelves unless staff put it on a bigger one at the counter (shelf_size_id).
-- New shops start as drafts that nobody can book until the owner opens them.
begin;

alter table public.bag_sizes
  add column shelves smallint not null default 0 check (shelves between 0 and 500),
  add column rank smallint not null default 0; -- small 1, medium 2, large 3: a bag may only move up
alter table public.booking_bags add column shelf_size_id smallint references public.bag_sizes;
alter table public.locations add column status text not null default 'open' check (status in ('draft', 'open', 'closed'));

update public.bag_sizes set rank = case name when 'Small' then 1 when 'Medium' then 2 when 'Large' then 3 else 2 end,
  shelves = case name when 'Small' then 25 when 'Medium' then 18 when 'Large' then 10 else 0 end;

-- total_space stays as the sum of the shelves, so totals elsewhere keep working
create function public.sum_shelves() returns trigger language plpgsql set search_path = '' as $$
begin
  update public.locations l set total_space = greatest(1, (select coalesce(sum(shelves), 0) from public.bag_sizes where location_id = l.id))
   where l.id = coalesce(new.location_id, old.location_id);
  return null;
end $$;
create trigger sum_shelves after insert or update of shelves or delete on public.bag_sizes
  for each row execute function public.sum_shelves();
update public.locations l set total_space = greatest(1, (select coalesce(sum(shelves), 0) from public.bag_sizes where location_id = l.id));

-- A booking's bags as {shelf size: count}, with any counter moves applied.
create function public.bags_of(p_booking uuid, p_moves jsonb default '{}') returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, n), '{}') from (
    select coalesce((p_moves ->> bb.id::text)::smallint, bb.shelf_size_id, bb.bag_size_id)::text k, count(*) n
      from public.booking_bags bb where bb.booking_id = p_booking group by 1) t
$$;

-- The most shelves of one size in use at any moment between p_from and p_to.
create function public.shelf_peak(p_location int, p_size smallint, p_from timestamptz, p_to timestamptz, p_skip uuid default null)
returns int language sql stable set search_path = '' as $$
  with active as (
    select bk.drop_at,
           case when bk.status = 'stored' then greatest(bk.pick_at, now()) else bk.pick_at end as end_at,
           (select count(*) from public.booking_bags bb
             where bb.booking_id = bk.id and coalesce(bb.shelf_size_id, bb.bag_size_id) = p_size) as used
      from public.bookings bk
     where bk.location_id = p_location and bk.id is distinct from p_skip
       and (bk.status = 'stored'
         or (bk.status = 'held' and bk.hold_expires_at > now())
         or (bk.status = 'confirmed' and not (
               now() > bk.drop_at + interval '2 hours'
               and exists (select 1 from public.payments p where p.booking_id = bk.id and p.method = 'location')
               and not exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid'))))
  ), points as (
    select p_from as at
    union
    select drop_at from active where drop_at > p_from and drop_at < p_to
  )
  select coalesce(max((select coalesce(sum(a.used), 0) from active a where a.drop_at <= pt.at and a.end_at > pt.at)), 0)::int
    from points pt
$$;

-- True when any size in p_bags ({size id: count}) would not fit.
create function public.room_short(p_location int, p_from timestamptz, p_to timestamptz, p_bags jsonb, p_skip uuid default null)
returns boolean language sql stable set search_path = '' as $$
  select exists (
    select 1 from jsonb_each_text(p_bags) b
      join public.bag_sizes s on s.id = b.key::smallint and s.location_id = p_location
     where b.value::int > 0 and public.shelf_peak(p_location, s.id, p_from, p_to, p_skip) + b.value::int > s.shelves)
$$;

-- Shelves left for each size over that time, as {size id: left}.
create function public.shelves_left(p_location int, p_from timestamptz, p_to timestamptz) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.id::text, greatest(s.shelves - public.shelf_peak(p_location, s.id, p_from, p_to), 0)), '{}')
    from public.bag_sizes s where s.location_id = p_location
$$;

create or replace function public.quote(p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  shop public.locations;
  v_count int; v_known int; v_hourly int; v_needed int; v_hours int; v_paid int; v_peak int;
  local_drop timestamp := p_drop at time zone 'Africa/Nairobi';
  local_pick timestamp := p_pick at time zone 'Africa/Nairobi';
begin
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
  v_paid := public.charged_hours(v_hours, shop.day_hours);

  return jsonb_build_object(
    'hours', v_hours, 'charged', v_paid, 'total', v_hourly * v_paid,
    'left', public.shelves_left(p_location, p_drop, p_pick),
    'error', case when public.room_short(p_location, p_drop, p_pick, p_bags) then 'full' end);
end $$;

create or replace function public.extend_booking(p_booking uuid, p_pick timestamptz, p_save boolean, p_staff uuid default null) returns jsonb
language plpgsql set search_path = '' as $$
declare
  bk public.bookings; shop public.locations; v_total int; v_needed int; v_hourly int;
  v_local timestamp := p_pick at time zone 'Africa/Nairobi';
begin
  select l.* into shop from public.locations l join public.bookings b on b.location_id = l.id where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is null or bk.status not in ('confirmed', 'stored') then return jsonb_build_object('error', 'cannot_change'); end if;
  -- once the late charge has started, more time may not be used to escape it
  if now() > bk.pick_at + interval '1 hour' then return jsonb_build_object('error', 'too_late'); end if;
  if p_pick is null or p_pick <= bk.pick_at or p_pick <= now() then return jsonb_build_object('error', 'later'); end if;
  if p_pick - bk.drop_at > interval '30 days' then return jsonb_build_object('error', 'too_far'); end if;
  if v_local::time < shop.opens_at or v_local::time > shop.closes_at or extract(isodow from v_local)::int = any (shop.closed_weekdays) then
    return jsonb_build_object('error', 'closed');
  end if;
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

create or replace function public.undo_no_show(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare bk public.bookings; v_needed int;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'no_show' or bk.pick_at <= now() then return jsonb_build_object('error', 'cannot_change'); end if;
  select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = p_booking;
  if public.room_short(bk.location_id, now(), bk.pick_at, public.bags_of(p_booking), p_booking) then
    return jsonb_build_object('error', 'full');
  end if;
  update public.bookings set status = 'confirmed' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'came_after_all');
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.record_payment(p_ref text, p_outcome text, p_method text)
returns text language plpgsql set search_path = '' as $$
declare
  pay public.payments; bk public.bookings; v_loc int; v_result text := 'paid'; v_needed int;
begin
  select b.location_id into v_loc from public.payments p join public.bookings b on b.id = p.booking_id
    where p.provider_ref = p_ref;
  if not found then return 'unknown'; end if;
  perform 1 from public.locations where id = v_loc for update;
  select * into pay from public.payments where provider_ref = p_ref for update;
  select * into bk from public.bookings where id = pay.booking_id for update;

  if p_outcome = 'failed' then
    update public.payments set status = 'failed' where id = pay.id and status = 'pending';
    return (select status from public.payments where id = pay.id);
  end if;
  if p_outcome = 'reversed' then
    if pay.status <> 'refunded' then
      update public.payments set status = 'refunded' where id = pay.id;
      insert into public.events (booking_id, action) values (bk.id, 'payment_reversed');
    end if;
    return 'refunded';
  end if;
  if p_outcome not in ('paid', 'mismatch') then return pay.status; end if;
  if pay.status in ('paid', 'refund_due', 'refunded') then return pay.status; end if;

  -- refund anything no longer owed. A late fee on an already paid booking is owed, so it counts.
  if p_outcome = 'mismatch' or bk.status in ('cancelled', 'no_show')
     or (bk.status <> 'expired' and (public.booking_owed(bk.id) ->> 'owed')::int < pay.amount)
     or (bk.status = 'expired' and exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid')) then
    v_result := 'refund_due';
  elsif bk.status in ('held', 'expired') then
    if bk.status = 'held' and bk.hold_expires_at > now() then
      update public.bookings set status = 'confirmed' where id = bk.id;
    else
      -- paid late: confirm only if the space is still there
      select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb
        join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = bk.id;
      if not public.room_short(v_loc, bk.drop_at, bk.pick_at, public.bags_of(bk.id), bk.id) then
        update public.bookings set status = 'confirmed' where id = bk.id;
      else
        update public.bookings set status = 'expired' where id = bk.id;
        v_result := 'refund_due';
      end if;
    end if;
  end if;

  update public.payments set status = v_result,
         method = case when p_method in ('mpesa', 'card') then p_method else method end
   where id = pay.id;
  insert into public.events (booking_id, action) values (bk.id, 'payment_' || v_result);
  return v_result;
end $$;

drop function public.check_in(uuid, uuid, jsonb);
create function public.check_in(p_booking uuid, p_staff uuid, p_tags jsonb, p_shelves jsonb default '{}')
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings; v_needed int; v_tags text[];
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id
    where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'confirmed' then return jsonb_build_object('error', 'not_confirmed'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  select array_agg(upper(left(trim(coalesce(p_tags ->> bb.id::text, '')), 20))) into v_tags
    from public.booking_bags bb where bb.booking_id = p_booking;
  if '' = any (v_tags) then return jsonb_build_object('error', 'tags'); end if;
  if (select count(distinct t) from unnest(v_tags) t) < cardinality(v_tags)
     or exists (select 1 from public.booking_bags bb join public.bookings b on b.id = bb.booking_id
                 where b.location_id = bk.location_id and b.status = 'stored' and upper(bb.tag) = any (v_tags)) then
    return jsonb_build_object('error', 'tag_taken');
  end if;
  -- staff may put a bag on a bigger size's shelf when its own is full; never a smaller one, never another shop's
  if exists (select 1 from jsonb_each_text(p_shelves) x
               left join public.booking_bags bb on bb.id = x.key::bigint and bb.booking_id = p_booking
               left join public.bag_sizes own on own.id = bb.bag_size_id
               left join public.bag_sizes up on up.id = x.value::smallint and up.location_id = bk.location_id
              where bb.id is null or up.id is null or up.shelves = 0 or up.rank < own.rank) then
    return jsonb_build_object('error', 'shelf');
  end if;
  -- early or very late arrivals need shelves for the time actually used
  if public.room_short(bk.location_id, now(), greatest(bk.pick_at, now() + interval '1 hour'), public.bags_of(p_booking, p_shelves), p_booking) then
    return jsonb_build_object('error', 'full');
  end if;
  update public.booking_bags bb set shelf_size_id = nullif(x.value::smallint, bb.bag_size_id)
    from jsonb_each_text(p_shelves) x where bb.id = x.key::bigint and bb.booking_id = p_booking;

  update public.booking_bags set tag = upper(left(trim(p_tags ->> id::text), 20)) where booking_id = p_booking;
  update public.bookings set status = 'stored' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_in');
  return jsonb_build_object('ok', true);
end $$;

-- A new shop, owner only (checked in the app before this runs). It starts as a draft with its sizes, shelves and prices.
create function public.add_shop(p_city text, p_name text, p_address text, p_landmark text, p_directions text,
  p_lat double precision, p_lng double precision, p_opens time, p_closes time, p_closed int[], p_day_hours int, p_sizes jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare v_id int;
begin
  if length(trim(coalesce(p_name, ''))) not between 2 and 60 or length(trim(coalesce(p_city, ''))) not between 2 and 40
     or length(trim(coalesce(p_address, ''))) not between 3 and 120 or length(trim(coalesce(p_landmark, ''))) > 80
     or length(trim(coalesce(p_directions, ''))) > 400 then
    return jsonb_build_object('error', 'words');
  end if;
  if p_lat not between -5 and 5 or p_lng not between 33 and 42 then return jsonb_build_object('error', 'place'); end if; -- Kenya
  if p_closes <= p_opens or p_day_hours not between 1 and 24
     or exists (select 1 from unnest(coalesce(p_closed, '{}')) d where d not between 1 and 7) then
    return jsonb_build_object('error', 'hours');
  end if;
  if jsonb_typeof(p_sizes) <> 'array' or jsonb_array_length(p_sizes) <> 3
     or exists (select 1 from jsonb_array_elements(p_sizes) z
                 where z ->> 'name' not in ('Small', 'Medium', 'Large')
                    or (z ->> 'price')::int not between 1 and 100000 or (z ->> 'shelves')::int not between 0 and 500)
     or (select count(distinct z ->> 'name') from jsonb_array_elements(p_sizes) z) <> 3
     or (select sum((z ->> 'shelves')::int) from jsonb_array_elements(p_sizes) z) < 1 then
    return jsonb_build_object('error', 'sizes');
  end if;
  insert into public.locations (city, name, address, landmark, directions, lat, lng, opens_at, closes_at, closed_weekdays, day_hours, total_space, status)
  values (trim(p_city), trim(p_name), trim(p_address), trim(p_landmark), trim(p_directions), p_lat, p_lng, p_opens, p_closes,
          coalesce(p_closed, '{}')::smallint[], p_day_hours, 1, 'draft')
  returning id into v_id;
  insert into public.bag_sizes (location_id, name, hourly_price, space, shelves, rank)
  select v_id, z ->> 'name', (z ->> 'price')::int, 1, (z ->> 'shelves')::int,
         case z ->> 'name' when 'Small' then 1 when 'Medium' then 2 else 3 end
    from jsonb_array_elements(p_sizes) z;
  return jsonb_build_object('id', v_id);
end $$;

-- Open a draft for bookings, or close a shop: closing stops new bookings and keeps every past one.
create function public.set_shop_status(p_location int, p_status text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if p_status not in ('open', 'closed') then return jsonb_build_object('error', 'bad_request'); end if;
  update public.locations set status = p_status where id = p_location;
  if not found then return jsonb_build_object('error', 'bad_request'); end if;
  return jsonb_build_object('ok', true);
end $$;

-- Shelves for each size. Never below what is on the shelves now.
create function public.save_shelves(p_location int, p_shelves jsonb) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from jsonb_each_text(p_shelves) x
               left join public.bag_sizes s on s.id = x.key::smallint and s.location_id = p_location
              where s.id is null or x.value::int not between 0 and 500
                 or x.value::int < public.shelf_peak(p_location, s.id, now(), now() + interval '1 minute')) then
    return jsonb_build_object('error', 'shelves');
  end if;
  update public.bag_sizes s set shelves = x.value::int from jsonb_each_text(p_shelves) x
   where s.id = x.key::smallint and s.location_id = p_location;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.bags_of(uuid, jsonb), public.shelf_peak(int, smallint, timestamptz, timestamptz, uuid),
  public.room_short(int, timestamptz, timestamptz, jsonb, uuid), public.shelves_left(int, timestamptz, timestamptz),
  public.check_in(uuid, uuid, jsonb, jsonb), public.sum_shelves(),
  public.add_shop(text, text, text, text, text, double precision, double precision, time, time, int[], int, jsonb),
  public.set_shop_status(int, text), public.save_shelves(int, jsonb) from public, anon, authenticated;
grant execute on function public.bags_of(uuid, jsonb), public.shelf_peak(int, smallint, timestamptz, timestamptz, uuid),
  public.room_short(int, timestamptz, timestamptz, jsonb, uuid), public.shelves_left(int, timestamptz, timestamptz),
  public.check_in(uuid, uuid, jsonb, jsonb),
  public.add_shop(text, text, text, text, text, double precision, double precision, time, time, int[], int, jsonb),
  public.set_shop_status(int, text), public.save_shelves(int, jsonb) to service_role;

commit;
