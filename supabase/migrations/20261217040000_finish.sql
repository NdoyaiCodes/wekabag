-- Daily maximum, changing a booking (more time, cancelled, did not arrive), refunds, cash counts, and read marks everyone shares.
begin;

-- A full day never costs more than this many hours. A booking keeps the figure it was made with.
alter table public.locations add column day_hours smallint not null default 8 check (day_hours between 1 and 24);
alter table public.bookings
  add column day_hours smallint not null default 8 check (day_hours between 1 and 24),
  add column late_read_at timestamptz; -- when staff marked the late pick-up as read

create function public.charged_hours(p_hours int, p_day int) returns int
language sql immutable set search_path = '' as $$
  select p_hours / 24 * p_day + least(p_hours % 24, p_day)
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
  v_paid := public.charged_hours(v_hours, shop.day_hours);
  v_peak := public.space_peak(p_location, p_drop, p_pick);

  return jsonb_build_object(
    'hours', v_hours, 'charged', v_paid, 'total', v_hourly * v_paid,
    'left', greatest(shop.total_space - v_peak, 0),
    'error', case when v_peak + v_needed > shop.total_space then 'full' end);
end $$;

create or replace function public.hold_from(p_source text, p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare v_made jsonb := public.create_hold(p_location, p_drop, p_pick, p_bags, p_name, p_phone, p_email, p_consent);
begin
  if v_made ? 'id' then
    update public.bookings set source = p_source, day_hours = (select day_hours from public.locations where id = p_location)
     where id = (v_made ->> 'id')::uuid;
  end if;
  return v_made;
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
    select public.charged_hours(late.hours, (select day_hours from b)) * coalesce((select sum(hourly_price) from public.booking_bags where booking_id = p_booking), 0)::int as late
      from late
  )
  select jsonb_build_object(
    'late', fee.late,
    'owed', case when b.status in ('held', 'confirmed', 'stored') then
      greatest(b.total + fee.late - coalesce((select sum(amount) from public.payments
        where booking_id = p_booking and status = 'paid'), 0)::int, 0) else 0 end)
    from b, fee
$$;


-- More time, for the customer or staff. Nothing is saved unless p_save is true, so the price can be shown first.
create function public.extend_booking(p_booking uuid, p_pick timestamptz, p_save boolean, p_staff uuid default null) returns jsonb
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
  if public.space_peak(bk.location_id, greatest(bk.pick_at, now()), p_pick, p_booking) + v_needed > shop.total_space then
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

-- Before the bags are dropped off. Money already received goes on the refund list. Customers (no p_staff) can cancel until their drop-off time.
create function public.cancel_booking(p_booking uuid, p_staff uuid default null) returns jsonb
language plpgsql set search_path = '' as $$
declare bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is null or bk.status not in ('held', 'confirmed') then return jsonb_build_object('error', 'cannot_change'); end if;
  if p_staff is null and now() > bk.drop_at then return jsonb_build_object('error', 'started'); end if;
  update public.bookings set status = 'cancelled' where id = p_booking;
  update public.payments set status = 'refund_due' where booking_id = p_booking and status = 'paid';
  -- a phone or card payment still on its way is left waiting: if it arrives, it becomes a refund by itself
  update public.payments set status = 'failed' where booking_id = p_booking and status = 'pending' and method = 'location';
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'cancelled');
  return jsonb_build_object('ok', true);
end $$;

-- Frees the space. The money stays, because the space was kept for them.
create function public.mark_no_show(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'confirmed' then return jsonb_build_object('error', 'cannot_change'); end if;
  if now() < bk.drop_at + interval '30 minutes' then return jsonb_build_object('error', 'too_soon'); end if;
  update public.bookings set status = 'no_show' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'no_show');
  return jsonb_build_object('ok', true);
end $$;

-- They came after all: only if there is still room.
create function public.undo_no_show(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare bk public.bookings; v_needed int;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'no_show' or bk.pick_at <= now() then return jsonb_build_object('error', 'cannot_change'); end if;
  select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = p_booking;
  if public.space_peak(bk.location_id, now(), bk.pick_at, p_booking) + v_needed > (select total_space from public.locations where id = bk.location_id) then
    return jsonb_build_object('error', 'full');
  end if;
  update public.bookings set status = 'confirmed' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'came_after_all');
  return jsonb_build_object('ok', true);
end $$;

-- Only records that the owner has sent the money back; it moves no money itself. p_amount is what the screen showed.
create function public.mark_refunded(p_booking uuid, p_staff uuid, p_amount int) returns jsonb
language plpgsql set search_path = '' as $$
declare v_due int;
begin
  perform 1 from public.bookings where id = p_booking for update;
  select coalesce(sum(amount), 0) into v_due from public.payments where booking_id = p_booking and status = 'refund_due';
  if v_due = 0 or v_due is distinct from p_amount then return jsonb_build_object('error', 'changed'); end if;
  update public.payments set status = 'refunded' where booking_id = p_booking and status = 'refund_due';
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'refunded');
  return jsonb_build_object('ok', true);
end $$;

create function public.read_late(p_code text, p_on boolean) returns boolean language sql set search_path = '' as $$
  update public.bookings set late_read_at = case when p_on then now() end where code = p_code and status = 'stored' returning true
$$;

-- What was in the till at the end of a day. Every count is kept; the newest one for a day is the one that counts.
create table public.cash_counts (
  id bigint generated always as identity primary key,
  location_id smallint not null references public.locations,
  staff_id uuid references public.staff on delete set null,
  day date not null,
  expected integer not null,
  counted integer not null check (counted between 0 and 100000000),
  created_at timestamptz not null default now()
);
create index on public.cash_counts (location_id, day, id desc);
create index on public.cash_counts (staff_id);
alter table public.cash_counts enable row level security;
revoke all on public.cash_counts from anon, authenticated, service_role;
grant select, insert on public.cash_counts to service_role;

-- The expected figure is worked out here and never sent back, so whoever counts does so without knowing it.
create function public.count_cash(p_location int, p_staff uuid, p_counted int) returns boolean
language sql set search_path = '' as $$
  with today as (select (now() at time zone 'Africa/Nairobi')::date as day)
  insert into public.cash_counts (location_id, staff_id, day, expected, counted)
  select p_location, p_staff, today.day, coalesce((
    select sum(p.amount) from public.payments p join public.bookings b on b.id = p.booking_id
     where b.location_id = p_location and p.method = 'location' and p.status in ('paid', 'refund_due')
       and p.paid_at >= today.day::timestamp at time zone 'Africa/Nairobi'), 0)::int, p_counted
    from today
  returning true
$$;

create function public.set_day_hours(p_location int, p_hours int) returns boolean language sql set search_path = '' as $$
  update public.locations set day_hours = p_hours where id = p_location returning true
$$;

revoke execute on function public.charged_hours(int, int), public.extend_booking(uuid, timestamptz, boolean, uuid), public.cancel_booking(uuid, uuid),
  public.mark_no_show(uuid, uuid), public.undo_no_show(uuid, uuid), public.mark_refunded(uuid, uuid, int), public.read_late(text, boolean),
  public.count_cash(int, uuid, int), public.set_day_hours(int, int) from public, anon, authenticated;
grant execute on function public.charged_hours(int, int), public.extend_booking(uuid, timestamptz, boolean, uuid), public.cancel_booking(uuid, uuid),
  public.mark_no_show(uuid, uuid), public.undo_no_show(uuid, uuid), public.mark_refunded(uuid, uuid, int), public.read_late(text, boolean),
  public.count_cash(int, uuid, int), public.set_day_hours(int, int) to service_role;

commit;
