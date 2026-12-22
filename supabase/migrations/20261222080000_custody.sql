-- M6 custody: every physical bag has its own status and history, bags can be collected one by one,
-- the counter checks the bag count and how the customer was verified, and problems become incidents.
begin;

-- 1. Each bag's own state. A tag is unique among the bags in a shop's care, and never changes once the bag is in.
alter table public.booking_bags
  add column status text not null default 'expected' check (status in ('expected', 'stored', 'released')),
  add column location_id int references public.locations,
  add column checked_in_at timestamptz,
  add column released_at timestamptz;
update public.booking_bags bb set status = case b.status when 'stored' then 'stored' else 'released' end,
       location_id = b.location_id, checked_in_at = coalesce(bb.checked_in_at, b.drop_at),
       released_at = case when b.status = 'collected' then b.pick_at end
  from public.bookings b where b.id = bb.booking_id and b.status in ('stored', 'collected');
create unique index booking_bags_tag_in_care on public.booking_bags (location_id, upper(tag)) where status = 'stored';

create function public.guard_bag() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'expected' then raise exception 'a bag that was in our care is never deleted'; end if;
    return old;
  end if;
  if old.status <> 'expected' and (new.tag is distinct from old.tag or new.booking_id <> old.booking_id or new.location_id is distinct from old.location_id) then
    raise exception 'a checked-in bag keeps its tag and booking';
  end if;
  if new.status <> old.status and not (old.status, new.status) in (('expected', 'stored'), ('stored', 'released')) then
    raise exception 'bag cannot go from % to %', old.status, new.status;
  end if;
  return new;
end $$;
create trigger guard_bag before update or delete on public.booking_bags for each row execute function public.guard_bag();

-- 2. The custody history: who did what to which bag, and how the customer was checked. It can't be changed.
create table public.custody_events (
  id bigint generated always as identity primary key,
  bag_id bigint not null references public.booking_bags,
  booking_id uuid not null references public.bookings,
  location_id int not null references public.locations,
  staff_id uuid not null, -- no reference, so the history stays when a staff account goes
  action text not null check (action in ('checked_in', 'released')),
  verified_by text check (verified_by in ('ticket_qr', 'id_document')),
  note text check (length(note) <= 300),
  created_at timestamptz not null default now()
);
alter table public.custody_events enable row level security;
create index custody_events_bag on public.custody_events (bag_id);
create index custody_events_booking on public.custody_events (booking_id);
create trigger custody_no_change before update or delete on public.custody_events for each row execute function public.audit_is_append_only();
create trigger custody_no_truncate before truncate on public.custody_events for each statement execute function public.audit_is_append_only();

-- 3. Check-in also needs the number of bags actually handed over.
drop function public.check_in(uuid, uuid, jsonb, jsonb);
drop function public.check_in_core(uuid, uuid, jsonb, jsonb);
create function public.check_in_core(p_booking uuid, p_staff uuid, p_tags jsonb, p_shelves jsonb, p_count int)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings; v_tags text[]; v_booked int;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id
    where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'confirmed' then return jsonb_build_object('error', 'not_confirmed'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  select count(*) into v_booked from public.booking_bags where booking_id = p_booking;
  if p_count is distinct from v_booked then
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'count_mismatch');
    return jsonb_build_object('error', case when p_count > v_booked then 'count_more' else 'count_fewer' end, 'booked', v_booked);
  end if;
  select array_agg(upper(left(trim(coalesce(p_tags ->> bb.id::text, '')), 20))) into v_tags
    from public.booking_bags bb where bb.booking_id = p_booking;
  if '' = any (v_tags) then return jsonb_build_object('error', 'tags'); end if;
  if (select count(distinct t) from unnest(v_tags) t) < cardinality(v_tags)
     or exists (select 1 from public.booking_bags bb
                 where bb.location_id = bk.location_id and bb.status = 'stored' and upper(bb.tag) = any (v_tags)) then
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
  if public.room_short(bk.location_id, now(), greatest(bk.pick_at, now() + interval '1 hour'), public.bags_of(p_booking, p_shelves), p_booking) then
    return jsonb_build_object('error', 'full');
  end if;
  update public.booking_bags bb set shelf_size_id = nullif(x.value::smallint, bb.bag_size_id)
    from jsonb_each_text(p_shelves) x where bb.id = x.key::bigint and bb.booking_id = p_booking;

  update public.booking_bags set tag = upper(left(trim(p_tags ->> id::text), 20)), status = 'stored',
         location_id = bk.location_id, checked_in_at = now()
   where booking_id = p_booking;
  insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action)
    select id, p_booking, bk.location_id, p_staff, 'checked_in' from public.booking_bags where booking_id = p_booking;
  update public.bookings set status = 'stored' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_in');
  return jsonb_build_object('ok', true);
end $$;

create function public.check_in(p_booking uuid, p_staff uuid, p_tags jsonb, p_shelves jsonb, p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need(p_staff, 'booking.check_in', public.booking_location(p_booking));
  return public.check_in_core(p_booking, p_staff, p_tags, p_shelves, p_count);
end $$;

-- 4. Hand bags back, all or some. The booking row lock means two staff can never release the same bag.
drop function public.check_out(uuid, uuid);
drop function public.check_out_core(uuid, uuid);
create function public.release_bags_core(p_booking uuid, p_staff uuid, p_bags bigint[], p_verified text, p_note text)
returns jsonb language plpgsql set search_path = '' as $$
declare bk public.bookings; v_left int;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'stored' then return jsonb_build_object('error', 'not_stored'); end if;
  if p_verified is null or p_verified not in ('ticket_qr', 'id_document') then return jsonb_build_object('error', 'verify'); end if;
  if coalesce(cardinality(p_bags), 0) = 0 then return jsonb_build_object('error', 'no_bags'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  -- every bag asked for must be this booking's and still with us
  if (select count(*) from public.booking_bags where booking_id = p_booking and status = 'stored' and id = any (p_bags))
     <> (select count(distinct b) from unnest(p_bags) b) then
    return jsonb_build_object('error', 'already_released');
  end if;
  update public.booking_bags set status = 'released', released_at = now() where booking_id = p_booking and id = any (p_bags);
  insert into public.custody_events (bag_id, booking_id, location_id, staff_id, action, verified_by, note)
    select id, p_booking, bk.location_id, p_staff, 'released', p_verified, nullif(left(trim(p_note), 300), '')
      from public.booking_bags where booking_id = p_booking and id = any (p_bags);
  select count(*) into v_left from public.booking_bags where booking_id = p_booking and status = 'stored';
  if v_left = 0 then
    update public.bookings set status = 'collected' where id = p_booking;
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_out');
  else
    insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'partly_collected');
  end if;
  return jsonb_build_object('ok', true, 'left', v_left);
end $$;

create function public.release_bags(p_booking uuid, p_staff uuid, p_bags bigint[], p_verified text, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need(p_staff, 'booking.check_out', public.booking_location(p_booking));
  return public.release_bags_core(p_booking, p_staff, p_bags, p_verified, p_note);
end $$;

-- 5. Incidents. Staff report them at their own shops; only the owner assigns, resolves and closes.
create table public.incidents (
  id bigint generated always as identity primary key,
  location_id int not null references public.locations,
  booking_id uuid references public.bookings,
  bag_id bigint references public.booking_bags,
  category text not null check (category in ('damage', 'missing', 'wrong_bag', 'dispute', 'late', 'payment', 'capacity', 'safety', 'other')),
  severity text not null check (severity in ('low', 'medium', 'high', 'critical')),
  observed_at timestamptz not null,
  description text not null check (length(description) between 10 and 2000),
  action_taken text check (length(action_taken) <= 1000),
  status text not null default 'open' check (status in ('open', 'under_review', 'awaiting_customer', 'resolved', 'closed')),
  reporter_id uuid not null,
  owner_id uuid,
  resolution text check (length(resolution) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status not in ('resolved', 'closed') or length(trim(resolution)) >= 3)
);
alter table public.incidents enable row level security;
create index incidents_open on public.incidents (location_id, status);
create index incidents_booking on public.incidents (booking_id);

create table public.incident_photos (
  id bigint generated always as identity primary key,
  incident_id bigint not null references public.incidents,
  path text not null unique check (path ~ '^\d+/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  staff_id uuid not null,
  created_at timestamptz not null default now()
);
alter table public.incident_photos enable row level security;
create index incident_photos_incident on public.incident_photos (incident_id);
create trigger incident_photos_no_change before update or delete on public.incident_photos for each row execute function public.audit_is_append_only();

create function public.report_incident_core(p_staff uuid, p_location int, p_booking uuid, p_bag bigint, p_category text,
  p_severity text, p_observed timestamptz, p_description text, p_action text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id bigint;
begin
  if p_booking is not null and not exists (select 1 from public.bookings where id = p_booking and location_id = p_location) then
    return jsonb_build_object('error', 'booking');
  end if;
  if p_bag is not null and not exists (select 1 from public.booking_bags where id = p_bag and booking_id = p_booking) then
    return jsonb_build_object('error', 'bag');
  end if;
  if p_observed is null or p_observed > now() + interval '5 minutes' or p_observed < now() - interval '30 days' then
    return jsonb_build_object('error', 'observed');
  end if;
  insert into public.incidents (location_id, booking_id, bag_id, category, severity, observed_at, description, action_taken, reporter_id)
    values (p_location, p_booking, p_bag, p_category, p_severity, p_observed, trim(p_description), nullif(trim(p_action), ''), p_staff)
    returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create function public.report_incident(p_staff uuid, p_location int, p_booking uuid, p_bag bigint, p_category text,
  p_severity text, p_observed timestamptz, p_description text, p_action text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_result jsonb;
begin
  perform public.need(p_staff, 'incident.create', p_location);
  v_result := public.report_incident_core(p_staff, p_location, p_booking, p_bag, p_category, p_severity, p_observed, p_description, p_action);
  if v_result ? 'id' then
    perform public.audit(p_staff, 'incident.create', p_location, 'incident:' || (v_result ->> 'id'), null,
      jsonb_build_object('category', p_category, 'severity', p_severity));
  end if;
  return v_result;
end $$;

-- Only who reported it (or the owner) adds photos, at most 5. The file itself sits in private storage.
create function public.add_incident_photo(p_staff uuid, p_incident bigint, p_path text, p_mime text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.incidents;
begin
  select * into i from public.incidents where id = p_incident for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  perform public.need(p_staff, 'incident.create', i.location_id);
  if i.reporter_id <> p_staff and not public.can(p_staff, 'incident.manage', i.location_id) then
    raise exception 'not allowed: incident photo' using errcode = '42501';
  end if;
  if i.status = 'closed' then return jsonb_build_object('error', 'closed'); end if;
  if (select count(*) from public.incident_photos where incident_id = p_incident) >= 5 then return jsonb_build_object('error', 'too_many'); end if;
  insert into public.incident_photos (incident_id, path, mime, staff_id) values (p_incident, p_path, p_mime, p_staff);
  return jsonb_build_object('ok', true);
end $$;

create function public.update_incident_core(p_staff uuid, p_incident bigint, p_status text, p_owner uuid, p_resolution text)
returns jsonb language plpgsql set search_path = '' as $$
declare i public.incidents;
begin
  select * into i from public.incidents where id = p_incident for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  if i.status = 'closed' then return jsonb_build_object('error', 'closed'); end if;
  if p_status in ('resolved', 'closed') and length(trim(coalesce(p_resolution, ''))) < 3 then return jsonb_build_object('error', 'resolution'); end if;
  if p_owner is not null and not exists (select 1 from public.staff where user_id = p_owner and active and role = 'owner') then
    return jsonb_build_object('error', 'owner');
  end if;
  update public.incidents set status = p_status, owner_id = p_owner, resolution = nullif(trim(p_resolution), ''), updated_at = now()
   where id = p_incident;
  return jsonb_build_object('ok', true);
end $$;

create function public.update_incident(p_staff uuid, p_incident bigint, p_status text, p_owner uuid, p_resolution text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_before jsonb; v_location int; v_result jsonb;
begin
  select location_id, jsonb_build_object('status', status, 'owner_id', owner_id) into v_location, v_before from public.incidents where id = p_incident;
  perform public.need(p_staff, 'incident.manage', v_location);
  v_result := public.update_incident_core(p_staff, p_incident, p_status, p_owner, p_resolution);
  if v_result ? 'ok' then
    perform public.audit(p_staff, 'incident.update', v_location, 'incident:' || p_incident, v_before,
      jsonb_build_object('status', p_status, 'owner_id', p_owner));
  end if;
  return v_result;
end $$;

-- staff may now report incidents; managing them stays with owners (anything not listed is owners only)
create or replace function public.can(p_staff uuid, p_permission text, p_location int default null) returns boolean
language sql stable set search_path = '' as $$
  select coalesce((
    select s.role = 'owner' or (
      p_permission = any (array[
        'booking.take_payment', 'booking.check_in', 'booking.check_out', 'booking.cancel',
        'booking.no_show', 'booking.extend', 'booking.walk_in', 'cash.count', 'incident.create'])
      and (p_location is null or exists (
        select 1 from public.staff_locations sl where sl.user_id = s.user_id and sl.location_id = p_location)))
    from public.staff s where s.user_id = p_staff and s.active), false)
$$;

-- 6. A private place for incident photos: never public, images only, 1 MB each. Only on Supabase itself.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('incident-photos', 'incident-photos', false, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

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
