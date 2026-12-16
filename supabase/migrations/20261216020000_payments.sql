-- M3: payments. Only the app server can call these.
begin;

alter table public.payments drop constraint payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('online', 'mpesa', 'card', 'location'));

-- The most space taken at any moment between two times, leaving out one booking if asked.
create function public.space_peak(p_location int, p_from timestamptz, p_to timestamptz, p_skip uuid default null)
returns int language sql set search_path = '' as $$
  with active as (
    select bk.drop_at,
           case when bk.status = 'stored' then greatest(bk.pick_at, now()) else bk.pick_at end as end_at,
           (select coalesce(sum(s.space), 0) from public.booking_bags bb
              join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = bk.id) as space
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
  select coalesce(max((select coalesce(sum(a.space), 0) from active a
                        where a.drop_at <= pt.at and a.end_at > pt.at)), 0)::int
    from points pt
$$;

create or replace function public.quote(p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb)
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
  v_peak := public.space_peak(p_location, p_drop, p_pick);

  return jsonb_build_object(
    'days', v_days, 'total', v_daily * v_days,
    'left', greatest(shop.total_space - v_peak, 0),
    'error', case when v_peak + v_needed > shop.total_space then 'full' end);
end $$;

create function public.confirm_at_location(p_booking uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  bk public.bookings;
begin
  perform 1 from public.locations l join public.bookings b on b.location_id = l.id
    where b.id = p_booking for update of l;
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status = 'confirmed' then return jsonb_build_object('ok', true); end if;
  if bk.status is distinct from 'held' or bk.hold_expires_at <= now() then
    return jsonb_build_object('error', 'expired');
  end if;
  -- stops one number reserving lots of space without paying
  if (select count(*) from public.bookings b
       where b.phone = bk.phone and b.status = 'confirmed' and b.pick_at > now()
         and not exists (select 1 from public.payments p where p.booking_id = b.id and p.status = 'paid')) >= 2 then
    return jsonb_build_object('error', 'too_many_unpaid');
  end if;
  update public.bookings set status = 'confirmed' where id = bk.id;
  insert into public.payments (booking_id, amount, method, status) values (bk.id, bk.total, 'location', 'pending');
  insert into public.events (booking_id, action) values (bk.id, 'pay_at_location');
  return jsonb_build_object('ok', true);
end $$;

-- Saves what Pesapal says about one payment. Safe to call any number of times.
create function public.record_payment(p_ref text, p_outcome text, p_method text)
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

  if p_outcome = 'mismatch' or bk.status in ('cancelled', 'no_show')
     or exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid') then
    v_result := 'refund_due';
  elsif bk.status in ('held', 'expired') then
    if bk.status = 'held' and bk.hold_expires_at > now() then
      update public.bookings set status = 'confirmed' where id = bk.id;
    else
      -- paid late: confirm only if the space is still there
      select coalesce(sum(s.space), 0) into v_needed from public.booking_bags bb
        join public.bag_sizes s on s.id = bb.bag_size_id where bb.booking_id = bk.id;
      if public.space_peak(v_loc, bk.drop_at, bk.pick_at, bk.id) + v_needed
           <= (select total_space from public.locations where id = v_loc) then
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

revoke execute on function public.space_peak(int, timestamptz, timestamptz, uuid),
  public.confirm_at_location(uuid), public.record_payment(text, text, text) from public, anon, authenticated;
grant execute on function public.space_peak(int, timestamptz, timestamptz, uuid),
  public.confirm_at_location(uuid), public.record_payment(text, text, text) to service_role;

commit;
