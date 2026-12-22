-- M1: named permissions, staff limited to the shops they work at, and an append-only history of sensitive actions.
-- Every staff action now goes through a guard. The original functions are renamed *_core and only the guards can run them.
begin;

-- Which shops each staff member works at. Owners work everywhere and need no rows.
create table public.staff_locations (
  user_id uuid not null references public.staff (user_id) on delete cascade,
  location_id smallint not null references public.locations (id) on delete cascade,
  primary key (user_id, location_id)
);
alter table public.staff_locations enable row level security;
-- staff working today keep every shop they could already use
insert into public.staff_locations select s.user_id, l.id from public.staff s cross join public.locations l where s.role = 'staff';

-- Who did what, with the state before and after. Rows can be added, never changed or removed.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  staff_id uuid, -- null: the customer, through their private link. No reference to staff, so emptying staff in a restore never touches the history
  action text not null,
  location_id smallint,
  target text,
  before jsonb,
  after jsonb,
  at timestamptz not null default now()
);
alter table public.audit_logs enable row level security;
create index audit_logs_at on public.audit_logs (at desc);

create function public.audit_is_append_only() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'audit_logs is append-only'; end $$;
create trigger audit_no_change before update or delete on public.audit_logs for each row execute function public.audit_is_append_only();
create trigger audit_no_truncate before truncate on public.audit_logs for each statement execute function public.audit_is_append_only();

-- What staff may do. Owners may do everything; anything not listed here is for owners only.
create function public.can(p_staff uuid, p_permission text, p_location int default null) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select s.role = 'owner' or (
      p_permission = any (array[
        'booking.take_payment', 'booking.check_in', 'booking.check_out', 'booking.cancel',
        'booking.no_show', 'booking.extend', 'booking.walk_in', 'cash.count'])
      and (p_location is null or exists (
        select 1 from public.staff_locations sl where sl.user_id = s.user_id and sl.location_id = p_location)))
    from public.staff s where s.user_id = p_staff and s.active), false)
$$;

create function public.need(p_staff uuid, p_permission text, p_location int) returns void
language plpgsql stable set search_path = '' as $$
begin
  if not public.can(p_staff, p_permission, p_location) then
    raise exception 'not allowed: %', p_permission using errcode = '42501';
  end if;
end $$;

create function public.audit(p_staff uuid, p_action text, p_location int, p_target text, p_before jsonb, p_after jsonb) returns void
language sql set search_path = '' as $$
  insert into public.audit_logs (staff_id, action, location_id, target, before, after)
  values (p_staff, p_action, p_location, p_target, p_before, p_after)
$$;

-- No names or phone numbers in the history: status, times and money only.
create function public.booking_state(p_booking uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('status', b.status, 'pick_at', b.pick_at, 'total', b.total,
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('amount', p.amount, 'status', p.status) order by p.id), '[]') from public.payments p where p.booking_id = b.id))
  from public.bookings b where b.id = p_booking
$$;
create function public.shop_state(p_location int) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(l) || jsonb_build_object('sizes',
    (select coalesce(jsonb_agg(to_jsonb(s) - 'location_id' order by s.id), '[]') from public.bag_sizes s where s.location_id = l.id))
  from public.locations l where l.id = p_location
$$;
create function public.booking_location(p_booking uuid) returns int language sql stable set search_path = '' as $$
  select location_id from public.bookings where id = p_booking
$$;

alter function public.take_payment rename to take_payment_core;
alter function public.start_prompt rename to start_prompt_core;
alter function public.check_in rename to check_in_core;
alter function public.check_out rename to check_out_core;
alter function public.cancel_booking rename to cancel_booking_core;
alter function public.mark_no_show rename to mark_no_show_core;
alter function public.undo_no_show rename to undo_no_show_core;
alter function public.mark_refunded rename to mark_refunded_core;
alter function public.extend_booking rename to extend_booking_core;
alter function public.count_cash rename to count_cash_core;
alter function public.hold_from rename to hold_from_core;
alter function public.save_shop rename to save_shop_core;
alter function public.save_shelves rename to save_shelves_core;
alter function public.set_shop_status rename to set_shop_status_core;
alter function public.set_day_hours rename to set_day_hours_core;
alter function public.set_daily_goal rename to set_daily_goal_core;
alter function public.add_shop rename to add_shop_core;
alter function public.set_staff_active rename to set_staff_active_core;
alter function public.save_template rename to save_template_core;
alter function public.choose_template rename to choose_template_core;
alter function public.delete_template rename to delete_template_core;

-- Counter actions on one booking

create function public.take_payment(p_booking uuid, p_staff uuid, p_amount int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  perform public.need(p_staff, 'booking.take_payment', loc);
  r := public.take_payment_core(p_booking, p_staff, p_amount);
  perform public.audit(p_staff, 'booking.take_payment', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

create function public.start_prompt(p_booking uuid, p_staff uuid, p_amount int, p_method text, p_ref text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need(p_staff, 'booking.take_payment', public.booking_location(p_booking));
  return public.start_prompt_core(p_booking, p_staff, p_amount, p_method, p_ref);
end $$;

create function public.check_in(p_booking uuid, p_staff uuid, p_tags jsonb, p_shelves jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need(p_staff, 'booking.check_in', public.booking_location(p_booking));
  return public.check_in_core(p_booking, p_staff, p_tags, p_shelves);
end $$;

create function public.check_out(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need(p_staff, 'booking.check_out', public.booking_location(p_booking));
  return public.check_out_core(p_booking, p_staff);
end $$;

-- p_staff null: the customer cancelling through their private link, which the server has already checked
create function public.cancel_booking(p_booking uuid, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  if p_staff is not null then perform public.need(p_staff, 'booking.cancel', loc); end if;
  r := public.cancel_booking_core(p_booking, p_staff);
  perform public.audit(p_staff, 'booking.cancel', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

create function public.mark_no_show(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  perform public.need(p_staff, 'booking.no_show', loc);
  r := public.mark_no_show_core(p_booking, p_staff);
  perform public.audit(p_staff, 'booking.no_show', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

create function public.undo_no_show(p_booking uuid, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  perform public.need(p_staff, 'booking.no_show', loc);
  r := public.undo_no_show_core(p_booking, p_staff);
  perform public.audit(p_staff, 'booking.undo_no_show', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

create function public.mark_refunded(p_booking uuid, p_staff uuid, p_amount int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  perform public.need(p_staff, 'booking.refund', loc);
  r := public.mark_refunded_core(p_booking, p_staff, p_amount);
  perform public.audit(p_staff, 'booking.refund', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

-- p_staff null: the customer, through their private link
create function public.extend_booking(p_booking uuid, p_pick timestamptz, p_save boolean, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  if p_staff is not null then perform public.need(p_staff, 'booking.extend', loc); end if;
  r := public.extend_booking_core(p_booking, p_pick, p_save, p_staff);
  if p_save then perform public.audit(p_staff, 'booking.extend', loc, p_booking::text, was, public.booking_state(p_booking)); end if;
  return r;
end $$;

-- A booking made at the counter needs a staff member who works at that shop; online bookings need no one.
create function public.hold_from(p_source text, p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_source not in ('web', 'mobile') then perform public.need(p_staff, 'booking.walk_in', p_location); end if;
  return public.hold_from_core(p_source, p_location, p_drop, p_pick, p_bags, p_name, p_phone, p_email, p_consent);
end $$;

create function public.count_cash(p_location int, p_staff uuid, p_counted int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r boolean;
begin
  perform public.need(p_staff, 'cash.count', p_location);
  r := public.count_cash_core(p_location, p_staff, p_counted);
  perform public.audit(p_staff, 'cash.count', p_location, null, null, jsonb_build_object('counted', p_counted));
  return r;
end $$;

-- Shop settings, for owners. p_staff is new: it says who made the change.

create function public.save_shop(p_staff uuid, p_location int, p_opens time, p_closes time, p_closed int[], p_goal int, p_prices jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := public.shop_state(p_location); r jsonb;
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  r := public.save_shop_core(p_location, p_opens, p_closes, p_closed, p_goal, p_prices);
  perform public.audit(p_staff, 'shop.settings', p_location, null, was, public.shop_state(p_location));
  return r;
end $$;

create function public.save_shelves(p_staff uuid, p_location int, p_shelves jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := public.shop_state(p_location); r jsonb;
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  r := public.save_shelves_core(p_location, p_shelves);
  perform public.audit(p_staff, 'shop.shelves', p_location, null, was, public.shop_state(p_location));
  return r;
end $$;

create function public.set_shop_status(p_staff uuid, p_location int, p_status text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare was jsonb := public.shop_state(p_location); r jsonb;
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  r := public.set_shop_status_core(p_location, p_status);
  perform public.audit(p_staff, 'shop.status', p_location, null, was, public.shop_state(p_location));
  return r;
end $$;

create function public.set_day_hours(p_staff uuid, p_location int, p_hours int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare was jsonb := public.shop_state(p_location); r boolean;
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  r := public.set_day_hours_core(p_location, p_hours);
  perform public.audit(p_staff, 'shop.day_hours', p_location, null, was, public.shop_state(p_location));
  return r;
end $$;

create function public.set_daily_goal(p_staff uuid, p_location smallint, p_goal int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare was jsonb := public.shop_state(p_location); r boolean;
begin
  perform public.need(p_staff, 'shop.settings', p_location);
  r := public.set_daily_goal_core(p_location, p_goal);
  perform public.audit(p_staff, 'shop.goal', p_location, null, was, public.shop_state(p_location));
  return r;
end $$;

create function public.add_shop(p_staff uuid, p_city text, p_name text, p_address text, p_landmark text, p_directions text,
  p_lat double precision, p_lng double precision, p_opens time, p_closes time, p_closed int[], p_day_hours int, p_sizes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.need(p_staff, 'shop.add', null);
  r := public.add_shop_core(p_city, p_name, p_address, p_landmark, p_directions, p_lat, p_lng, p_opens, p_closes, p_closed, p_day_hours, p_sizes);
  if r ? 'id' then perform public.audit(p_staff, 'shop.add', (r->>'id')::int, null, null, public.shop_state((r->>'id')::int)); end if;
  return r;
end $$;

-- Team, for owners

create function public.set_staff_active(p_by uuid, p_staff uuid, p_active boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r boolean;
begin
  perform public.need(p_by, 'staff.manage', null);
  r := public.set_staff_active_core(p_staff, p_active);
  if r then perform public.audit(p_by, 'staff.active', null, p_staff::text, jsonb_build_object('active', not p_active), jsonb_build_object('active', p_active)); end if;
  return r;
end $$;

-- Replaces the shops a staff member works at. Owners are not limited, so they can't be given shops.
create function public.set_staff_shops(p_by uuid, p_staff uuid, p_locations int[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare was int[];
begin
  perform public.need(p_by, 'staff.manage', null);
  if not exists (select 1 from public.staff where user_id = p_staff and role = 'staff') then return false; end if;
  select coalesce(array_agg(location_id order by location_id), '{}') into was from public.staff_locations where user_id = p_staff;
  delete from public.staff_locations where user_id = p_staff;
  insert into public.staff_locations select p_staff, l.id from public.locations l where l.id = any (p_locations);
  perform public.audit(p_by, 'staff.shops', null, p_staff::text, to_jsonb(was),
    (select coalesce(to_jsonb(array_agg(location_id order by location_id)), '[]') from public.staff_locations where user_id = p_staff));
  return true;
end $$;

-- Message wording, for owners

create function public.save_template(p_staff uuid, p_id int, p_step text, p_name text, p_body text) returns text
language plpgsql security definer set search_path = '' as $$
declare was jsonb := (select to_jsonb(t) from public.message_templates t where t.id = p_id); r text;
begin
  perform public.need(p_staff, 'messages.templates', null);
  r := public.save_template_core(p_id, p_step, p_name, p_body);
  if r = 'ok' then perform public.audit(p_staff, 'messages.save', null, coalesce(p_id::text, p_step), was, jsonb_build_object('step', p_step, 'name', p_name, 'body', p_body)); end if;
  return r;
end $$;

create function public.choose_template(p_staff uuid, p_id int) returns text
language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  perform public.need(p_staff, 'messages.templates', null);
  r := public.choose_template_core(p_id);
  if r = 'ok' then perform public.audit(p_staff, 'messages.choose', null, p_id::text, null, null); end if;
  return r;
end $$;

create function public.delete_template(p_staff uuid, p_id int) returns text
language plpgsql security definer set search_path = '' as $$
declare was jsonb := (select to_jsonb(t) from public.message_templates t where t.id = p_id); r text;
begin
  perform public.need(p_staff, 'messages.templates', null);
  r := public.delete_template_core(p_id);
  if r = 'ok' then perform public.audit(p_staff, 'messages.delete', null, p_id::text, was, null); end if;
  return r;
end $$;

-- Owners' two-step sign-in. The secret is sealed by the app with its own key; the database never sees it in the clear.
alter table public.staff add column totp_secret text, add column totp_last_step bigint;

-- Each code works once: a step at or before the last one used is refused.
create function public.use_totp_step(p_staff uuid, p_step bigint) returns boolean
language sql set search_path = '' as $$
  with used as (
    update public.staff set totp_last_step = p_step
    where user_id = p_staff and active and totp_secret is not null and (totp_last_step is null or totp_last_step < p_step)
    returning 1)
  select exists (select 1 from used)
$$;

-- Turns two-step sign-in on for an owner who has none yet. Changing it later is done by the owner in Supabase (docs/ASSUMPTIONS.md).
create function public.set_two_step(p_staff uuid, p_sealed text, p_step bigint) returns boolean
language plpgsql set search_path = '' as $$
begin
  update public.staff set totp_secret = p_sealed, totp_last_step = p_step
  where user_id = p_staff and role = 'owner' and active and totp_secret is null;
  if not found then return false; end if;
  perform public.audit(p_staff, 'staff.two_step', null, p_staff::text, jsonb_build_object('on', false), jsonb_build_object('on', true));
  return true;
end $$;

-- Only the server may run anything, and nothing may skip a guard by calling a *_core function directly.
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
