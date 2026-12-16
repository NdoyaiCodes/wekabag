-- Dashboard: cities and locations, a daily takings goal, and the moment money was actually received.
begin;

alter table public.locations
  add column daily_goal integer check (daily_goal > 0),
  add column city text not null default 'Nairobi',
  add column address text not null default '',
  add column landmark text not null default '', -- what the map link points to
  add column directions text not null default '',
  add column lat double precision not null default -1.286, -- for the weather
  add column lng double precision not null default 36.817;

-- made-up bookings are marked, so supabase/demo/remove.sql can clear them before a real launch
alter table public.bookings add column demo boolean not null default false;
create index on public.bookings (demo) where demo;
alter table public.payments add column paid_at timestamptz;

-- best guess for older payments: the counter event if there is one, else when the record was made
update public.payments p set paid_at = coalesce(
  (select max(e.created_at) from public.events e
    where p.method = 'location' and e.booking_id = p.booking_id and e.action = 'counter_payment'), p.created_at)
 where p.status = 'paid';

create function public.stamp_paid() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status = 'paid' and new.paid_at is null then new.paid_at := now(); end if;
  return new;
end $$;
create trigger stamp_paid before insert or update on public.payments
  for each row execute function public.stamp_paid();
create index on public.payments (paid_at);
create index on public.events (created_at);

create function public.set_daily_goal(p_location smallint, p_goal integer) returns boolean
language sql set search_path = '' as $$
  update public.locations set daily_goal = p_goal where id = p_location returning true
$$;

-- Invented demo locations. The landmarks are real places; the shops are not.
update public.locations set name = 'Nairobi CBD', address = 'Moi Avenue', landmark = 'Kenya National Archives', lat = -1.285, lng = 36.826,
  directions = 'From the National Archives, walk north on Moi Avenue for 2 minutes. Look for the lime sign on your right.'
 where id = 1;
insert into public.locations (city, name, lat, lng, total_space, daily_goal, address, landmark, directions) values
  ('Nairobi', 'Westlands', -1.261, 36.802, 36, 8000, 'Karuna Road', 'Sarit Centre',
   'Leave Sarit Centre by the main gate and turn left. The shop is 100 metres along, next to the taxi stand.'),
  ('Nairobi', 'Nairobi Airport', -1.319, 36.927, 48, 10500, 'Airport North Road', 'Jomo Kenyatta International Airport',
   'From Arrivals, follow the signs to the car park. The shop is by the pay station on the ground floor.'),
  ('Mombasa', 'Old Town', -4.063, 39.679, 32, 7000, 'Nkrumah Road', 'Fort Jesus',
   'Face away from the Fort Jesus entrance and walk up Nkrumah Road for 3 minutes. The shop is on the left.'),
  ('Mombasa', 'Moi Avenue', -4.0625, 39.663, 40, 9000, 'Moi Avenue', 'Mombasa Tusks',
   'Walk under the tusks towards the city centre. The shop is on the second corner, above street level.'),
  ('Mombasa', 'Nyali', -4.022, 39.712, 28, 6000, 'Links Road', 'City Mall Nyali',
   'From the mall entrance, cross Links Road at the lights. The shop is beside the matatu stage.'),
  ('Kisumu', 'Kisumu Town', -0.103, 34.752, 30, 6500, 'Oginga Odinga Street', 'Jubilee Market Kisumu',
   'From the market, walk towards the lake along Oginga Odinga Street for 5 minutes. The shop is on the right.'),
  ('Kisumu', 'Dunga Beach', -0.145, 34.736, 20, 4500, 'Dunga Road', 'Dunga Beach',
   'Follow the road to the beach car park. The shop is the first door before the boat launch.'),
  ('Eldoret', 'Eldoret Town', 0.517, 35.273, 28, 6000, 'Uganda Road', 'Zion Mall Eldoret',
   'Leave Zion Mall and turn right on Uganda Road. The shop is 2 minutes along, before the roundabout.'),
  ('Eldoret', 'Eldoret Airport', 0.404, 35.239, 20, 4500, 'Kisumu Road', 'Eldoret International Airport',
   'Come out of Arrivals and turn left. The shop is at the end of the covered walkway.');
insert into public.bag_sizes (location_id, name, daily_price, space)
select l.id, size.name, size.price, size.space
from public.locations l,
  (values ('Small', 200, 1), ('Medium', 350, 1), ('Large', 500, 2)) as size (name, price, space)
where l.id <> 1;

revoke execute on function public.stamp_paid(), public.set_daily_goal(smallint, integer) from public, anon, authenticated;
grant execute on function public.set_daily_goal(smallint, integer) to service_role;

-- counter payments by phone prompt (M-Pesa or Airtel Money)
alter table public.payments drop constraint payments_method_check;
alter table public.payments add constraint payments_method_check
  check (method in ('mpesa', 'airtel', 'card', 'location', 'online'));

create function public.start_prompt(p_booking uuid, p_staff uuid, p_amount int, p_method text, p_ref text)
returns jsonb language plpgsql set search_path = '' as $$
declare bk public.bookings; v_owed int;
begin
  select * into bk from public.bookings where id = p_booking for update; -- two staff cannot charge at once
  if bk.status is null or bk.status not in ('held', 'confirmed', 'stored')
     or (bk.status = 'held' and bk.hold_expires_at <= now()) then
    return jsonb_build_object('error', 'not_payable');
  end if;
  if p_method is null or p_method not in ('mpesa', 'airtel') then return jsonb_build_object('error', 'not_payable'); end if;
  v_owed := (public.booking_owed(p_booking) ->> 'owed')::int;
  if v_owed = 0 or v_owed is distinct from p_amount then return jsonb_build_object('error', 'changed'); end if;
  -- the customer has 3 minutes to answer, so never send a second prompt on top of the first
  if exists (select 1 from public.payments where booking_id = p_booking and status = 'pending'
             and method in ('mpesa', 'airtel') and created_at > now() - interval '3 minutes') then
    return jsonb_build_object('error', 'waiting');
  end if;
  insert into public.payments (booking_id, amount, method, status, provider_ref, recorded_by)
  values (p_booking, v_owed, p_method, 'pending', p_ref, p_staff);
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'payment_prompt');
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.start_prompt(uuid, uuid, int, text, text) from public, anon, authenticated;
grant execute on function public.start_prompt(uuid, uuid, int, text, text) to service_role;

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

commit;
