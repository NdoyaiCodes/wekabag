-- What staff can change in Settings, and a tag can only be on one stored bag per shop.
begin;

alter table public.locations add column thanks_note text not null default 'Thank you for trusting me with your bags. Enjoy your day!'
  check (char_length(thanks_note) between 1 and 300);
alter table public.staff
  add column active boolean not null default true, -- false locks the person out but keeps their history
  add column signed_out_at timestamptz;            -- sessions started before this no longer count

-- The server checks that the caller is the owner; these checks keep the figures sensible.
create function public.save_shop(p_location int, p_opens time, p_closes time, p_closed int[], p_goal int, p_prices jsonb)
returns jsonb language plpgsql set search_path = '' as $$
begin
  if p_opens is null or p_closes is null or p_closes <= p_opens then return jsonb_build_object('error', 'hours'); end if;
  if p_closed is null or not p_closed <@ array[1,2,3,4,5,6,7] or cardinality(p_closed) > 6 then return jsonb_build_object('error', 'days'); end if;
  if p_goal is null or p_goal not between 1 and 10000000 then return jsonb_build_object('error', 'goal'); end if;
  if exists (select 1 from public.bag_sizes s where s.location_id = p_location
              and coalesce((p_prices ->> s.id::text)::int, 0) not between 1 and 100000) then
    return jsonb_build_object('error', 'prices');
  end if;
  update public.locations set opens_at = p_opens, closes_at = p_closes, closed_weekdays = p_closed::smallint[], daily_goal = p_goal
   where id = p_location;
  if not found then return jsonb_build_object('error', 'shop'); end if;
  -- bookings already made keep the price they were given
  update public.bag_sizes s set hourly_price = (p_prices ->> s.id::text)::int where s.location_id = p_location;
  return jsonb_build_object('ok', true);
end $$;

create function public.save_note(p_location int, p_note text) returns boolean language sql set search_path = '' as $$
  update public.locations set thanks_note = p_note where id = p_location returning true
$$;
create function public.rename_staff(p_staff uuid, p_name text) returns boolean language sql set search_path = '' as $$
  update public.staff set name = p_name where user_id = p_staff returning true
$$;
-- the time comes from the app server, the same clock that dates the sessions
create function public.end_sessions(p_staff uuid, p_at timestamptz) returns boolean language sql set search_path = '' as $$
  update public.staff set signed_out_at = p_at where user_id = p_staff returning true
$$;
-- owners are never locked out from here, so there is always someone who can undo it
create function public.set_staff_active(p_staff uuid, p_active boolean) returns boolean language sql set search_path = '' as $$
  update public.staff set active = p_active where user_id = p_staff and role = 'staff' returning true
$$;

create or replace function public.check_in(p_booking uuid, p_staff uuid, p_tags jsonb)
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
  -- early or very late arrivals need space for the time actually used
  select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb
    join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = p_booking;
  if public.space_peak(bk.location_id, now(), greatest(bk.pick_at, now() + interval '1 hour'), p_booking) + v_needed
       > (select total_space from public.locations where id = bk.location_id) then
    return jsonb_build_object('error', 'full');
  end if;

  update public.booking_bags set tag = upper(left(trim(p_tags ->> id::text), 20)) where booking_id = p_booking;
  update public.bookings set status = 'stored' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_in');
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.save_shop(int, time, time, int[], int, jsonb), public.save_note(int, text), public.rename_staff(uuid, text),
  public.end_sessions(uuid, timestamptz), public.set_staff_active(uuid, boolean) from public, anon, authenticated;
grant execute on function public.save_shop(int, time, time, int[], int, jsonb), public.save_note(int, text), public.rename_staff(uuid, text),
  public.end_sessions(uuid, timestamptz), public.set_staff_active(uuid, boolean) to service_role;

commit;
