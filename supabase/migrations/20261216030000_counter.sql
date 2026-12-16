-- M4: the shop counter. Only the app server can call these, after checking the staff login.
begin;

-- What this booking still owes right now, including late days.
create function public.booking_owed(p_booking uuid)
returns jsonb language sql set search_path = '' as $$
  with b as (select * from public.bookings where id = p_booking),
  late as (
    -- more than 1 hour late adds one day for every started 24 hours
    select case when b.status = 'stored' and now() > b.pick_at + interval '1 hour'
                then ceil(extract(epoch from (now() - b.pick_at)) / 86400)::int else 0 end as days
      from b
  ), fee as (
    select late.days * coalesce((select sum(daily_price) from public.booking_bags where booking_id = p_booking), 0)::int as late
      from late
  )
  select jsonb_build_object(
    'late', fee.late,
    'owed', case when b.status in ('held', 'confirmed', 'stored') then
      greatest(b.total + fee.late - coalesce((select sum(amount) from public.payments
        where booking_id = p_booking and status = 'paid'), 0)::int, 0) else 0 end)
    from b, fee
$$;

-- Staff record money taken at the counter. p_amount is what the screen showed, so stale screens are refused.
create function public.take_payment(p_booking uuid, p_staff uuid, p_amount int)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings; v_owed int;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id
    where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is null or bk.status not in ('held', 'confirmed', 'stored')
     or (bk.status = 'held' and bk.hold_expires_at <= now()) then
    return jsonb_build_object('error', 'not_payable');
  end if;
  v_owed := (public.booking_owed(p_booking) ->> 'owed')::int;
  if v_owed = 0 or v_owed <> p_amount then return jsonb_build_object('error', 'changed'); end if;

  update public.payments set status = 'paid', recorded_by = p_staff
   where booking_id = p_booking and method = 'location' and status = 'pending' and amount = v_owed;
  if not found then
    insert into public.payments (booking_id, amount, method, status, recorded_by)
    values (p_booking, v_owed, 'location', 'paid', p_staff);
  end if;
  if bk.status = 'held' then update public.bookings set status = 'confirmed' where id = p_booking; end if;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'counter_payment');
  return jsonb_build_object('ok', true);
end $$;

-- p_tags looks like {"12": "A7"} (bag id: tag number).
create function public.check_in(p_booking uuid, p_staff uuid, p_tags jsonb)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings; v_needed int;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id
    where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'confirmed' then return jsonb_build_object('error', 'not_confirmed'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  if exists (select 1 from public.booking_bags bb
              where bb.booking_id = p_booking and coalesce(trim(p_tags ->> bb.id::text), '') = '') then
    return jsonb_build_object('error', 'tags');
  end if;
  -- early or very late arrivals need space for the time actually used
  select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb
    join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = p_booking;
  if public.space_peak(bk.location_id, now(), greatest(bk.pick_at, now() + interval '1 hour'), p_booking) + v_needed
       > (select total_space from public.locations where id = bk.location_id) then
    return jsonb_build_object('error', 'full');
  end if;

  update public.booking_bags set tag = left(trim(p_tags ->> id::text), 20) where booking_id = p_booking;
  update public.bookings set status = 'stored' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_in');
  return jsonb_build_object('ok', true);
end $$;

create function public.check_out(p_booking uuid, p_staff uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is distinct from 'stored' then return jsonb_build_object('error', 'not_stored'); end if;
  if (public.booking_owed(p_booking) ->> 'owed')::int > 0 then return jsonb_build_object('error', 'unpaid'); end if;
  update public.bookings set status = 'collected' where id = p_booking;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'checked_out');
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.booking_owed(uuid), public.take_payment(uuid, uuid, int),
  public.check_in(uuid, uuid, jsonb), public.check_out(uuid, uuid) from public, anon, authenticated;
grant execute on function public.booking_owed(uuid), public.take_payment(uuid, uuid, int),
  public.check_in(uuid, uuid, jsonb), public.check_out(uuid, uuid) to service_role;

commit;
