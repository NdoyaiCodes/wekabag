-- M6 additions: missing bags, an owner override for unusual hand-overs, condition notes at check-in,
-- shelves freed as soon as each bag leaves, and a message for when only some bags are collected.
begin;

-- 1. A bag can be marked missing (it stays on the booking, off the shelf) and found again.
alter table public.booking_bags drop constraint booking_bags_status_check,
  add constraint booking_bags_status_check check (status in ('expected', 'stored', 'released', 'missing'));
drop index public.booking_bags_tag_in_care;
create unique index booking_bags_tag_in_care on public.booking_bags (location_id, upper(tag)) where status in ('stored', 'missing');

create or replace function public.guard_bag() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'expected' then raise exception 'a bag that was in our care is never deleted'; end if;
    return old;
  end if;
  if old.status <> 'expected' and (new.tag is distinct from old.tag or new.booking_id <> old.booking_id or new.location_id is distinct from old.location_id) then
    raise exception 'a checked-in bag keeps its tag and booking';
  end if;
  if new.status <> old.status and not (old.status, new.status) in
     (('expected', 'stored'), ('stored', 'released'), ('stored', 'missing'), ('missing', 'stored')) then
    raise exception 'bag cannot go from % to %', old.status, new.status;
  end if;
  return new;
end $$;

alter table public.custody_events drop constraint custody_events_action_check,
  add constraint custody_events_action_check check (action in ('checked_in', 'released', 'noted', 'missing', 'found')),
  drop constraint custody_events_verified_by_check,
  add constraint custody_events_verified_by_check check (verified_by in ('ticket_qr', 'id_document', 'owner_override'));

-- 2. Shelves: a bag handed back or missing no longer takes one, even while the rest of its booking stays.
create or replace function public.shelf_peak(p_location int, p_size smallint, p_from timestamptz, p_to timestamptz, p_skip uuid default null)
returns int language sql stable set search_path = '' as $$
  with active as (
    select bk.drop_at,
           case when bk.status = 'stored' then greatest(bk.pick_at, now()) else bk.pick_at end as end_at,
           (select count(*) from public.booking_bags bb
             where bb.booking_id = bk.id and coalesce(bb.shelf_size_id, bb.bag_size_id) = p_size
               and bb.status in ('expected', 'stored')) as used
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

-- 3. Hand-over: the owner may release without the usual check, with a written reason. A missing bag keeps the booking open.
create or replace function public.release_bags_core(p_booking uuid, p_staff uuid, p_bags bigint[], p_verified text, p_note text)
returns jsonb language plpgsql set search_path = '' as $$
declare bk public.bookings; v_left int;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'stored' then return jsonb_build_object('error', 'not_stored'); end if;
  if p_verified is null or p_verified not in ('ticket_qr', 'id_document', 'owner_override') then return jsonb_build_object('error', 'verify'); end if;
  if p_verified = 'owner_override' then
    if not public.can(p_staff, 'booking.release_override', bk.location_id) then return jsonb_build_object('error', 'override'); end if;
    if length(trim(coalesce(p_note, ''))) < 10 then return jsonb_build_object('error', 'reason'); end if;
  end if;
  if coalesce(cardinality(p_bags), 0) = 0 then return jsonb_build_object('error', 'no_bags'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  if (select count(*) from public.booking_bags where booking_id = p_booking and status = 'stored' and id = any (p_bags))
     <> (select count(distinct b) from unnest(p_bags) b) then
    return jsonb_build_object('error', 'already_released');
  end if;
  update public.booking_bags set status = 'released', released_at = now() where booking_id = p_booking and id = any (p_bags);
  insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action, verified_by, note)
    select id, p_booking, bk.location_id, p_staff, 'released', p_verified, nullif(left(trim(p_note), 300), '')
      from public.booking_bags where booking_id = p_booking and id = any (p_bags);
  select count(*) into v_left from public.booking_bags where booking_id = p_booking and status in ('stored', 'missing');
  if v_left = 0 then
    update public.bookings set status = 'collected' where id = p_booking;
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_out');
  else
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'partly_collected');
  end if;
  return jsonb_build_object('ok', true, 'left', v_left);
end $$;

-- 4. A note on a bag's condition, such as damage it arrived with. Earlier notes stay in the history.
create function public.note_bag(p_staff uuid, p_bag bigint, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare bag public.booking_bags; v_location int;
begin
  select * into bag from public.booking_bags where id = p_bag for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  v_location := public.booking_location(bag.booking_id);
  perform public.need(p_staff, 'booking.check_in', v_location);
  if bag.status not in ('expected', 'stored') then return jsonb_build_object('error', 'not_here'); end if;
  if length(trim(coalesce(p_note, ''))) < 3 then return jsonb_build_object('error', 'note'); end if;
  update public.booking_bags set condition_note = left(trim(p_note), 300) where id = p_bag;
  if bag.status = 'stored' then
    insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action, note)
      values (p_bag, bag.booking_id, v_location, p_staff, 'noted', left(trim(p_note), 300));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 5. Missing and found. Marking a bag missing also opens a critical incident, so the owner sees it at once.
create function public.mark_bag_missing(p_staff uuid, p_bag bigint, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare bag public.booking_bags; v_id bigint;
begin
  select * into bag from public.booking_bags where id = p_bag for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  perform public.need(p_staff, 'incident.create', bag.location_id);
  perform 1 from public.bookings where id = bag.booking_id for update;
  if bag.status <> 'stored' then return jsonb_build_object('error', 'not_stored'); end if;
  update public.booking_bags set status = 'missing' where id = p_bag;
  insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action, note)
    values (p_bag, bag.booking_id, bag.location_id, p_staff, 'missing', nullif(left(trim(p_note), 300), ''));
  insert into public.incidents (location_id, booking_id, bag_id, category, severity, observed_at, description, reporter_id)
    values (bag.location_id, bag.booking_id, p_bag, 'missing', 'critical', now(),
            'Bag with tag ' || bag.tag || ' is not on its shelf.' || coalesce(' ' || nullif(left(trim(p_note), 300), ''), ''), p_staff)
    returning id into v_id;
  perform public.audit(p_staff, 'bag.missing', bag.location_id, 'bag:' || p_bag, null, jsonb_build_object('incident', v_id));
  return jsonb_build_object('ok', true, 'incident', v_id);
end $$;

create function public.mark_bag_found(p_staff uuid, p_bag bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare bag public.booking_bags;
begin
  select * into bag from public.booking_bags where id = p_bag for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  perform public.need(p_staff, 'incident.create', bag.location_id);
  if bag.status <> 'missing' then return jsonb_build_object('error', 'not_missing'); end if;
  update public.booking_bags set status = 'stored' where id = p_bag;
  insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action)
    values (p_bag, bag.booking_id, bag.location_id, p_staff, 'found');
  perform public.audit(p_staff, 'bag.found', bag.location_id, 'bag:' || p_bag, null, null);
  return jsonb_build_object('ok', true);
end $$;

-- 6. A message for when only some bags have been collected.
alter table public.message_templates drop constraint message_templates_step_check,
  add constraint message_templates_step_check check (step in ('booked', 'arriving', 'stored', 'partial', 'pickup', 'late', 'collected'));
insert into public.message_templates (step, chosen, name, body) values
('partial', true, 'Some bags collected', E'Hello {name}, you have collected some of your bags. The rest stay safe with Wekabag (demo) {branch} until {pickup}.\n\nBooking code: {code}\nYour ticket: {ticket}\n\n{staff}, {branch} branch');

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
