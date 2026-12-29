-- Made-up activity for every shop: the last 60 calendar days plus the next 7 days.
-- Safe to rerun: refreshes the static history without touching live simulation bookings.
-- The phone numbers start +2540, which no Kenyan phone uses, so nobody real can be messaged.
begin;

delete from public.events e using public.bookings b
 where b.id = e.booking_id and b.demo and b.demo_simulation_run_id is null;
delete from public.payments p using public.bookings b
 where b.id = p.booking_id and b.demo and b.demo_simulation_run_id is null;
delete from public.messages m using public.bookings b
 where m.booking_id = b.id and m.demo and b.demo_simulation_run_id is null;
delete from public.bookings where demo and demo_simulation_run_id is null;
update public.locations set daily_goal = 18000 where id = 1 and daily_goal is null;

do $$
declare
  shop record; v_day date; v_drop timestamptz; v_pick timestamptz; v_made timestamptz; v_status text; v_id uuid;
  v_staff uuid := (select user_id from public.staff order by role limit 1);
  v_names text[] := array['Amina','Brian','Grace','Joseph','Leila','Peter','Sofia','David','Ruth','Tom','Njeri','Ali','Wanjiku',
    'Otieno','Achieng','Kiprop','Chebet','Hassan','Fatuma','Mwangi','Zawadi','Baraka','Neema','Juma','Kamau','Wambui','Cheruto','Omondi'];
  v_hours int; v_total int; v_hourly int; v_space int; v_online boolean; v_walk boolean; n int := 0; v_tag int; today date := (now() at time zone 'Africa/Nairobi')::date;
begin
  perform setseed(0.42);
  for shop in select * from public.locations order by id loop
    v_tag := 0;
    for v_day in select generate_series(today - 59, today + 7, interval '1 day')::date loop
      -- busier at weekends and in bigger shops, slowly growing, thinner the further ahead
      for i in 1 .. greatest(1, round(shop.total_space / 3.2 * (0.75 + random() * 0.5)
          * case when extract(isodow from v_day) >= 6 then 1.3 else 1 end
          * (1 + (v_day - today) / 120.0)
          * case when v_day > today then 0.9 - (v_day - today) * 0.1 else 1 end)::int) loop
        n := n + 1;
        v_drop := (v_day + interval '7 hours' + floor(random() * 144) * interval '5 minutes') at time zone 'Africa/Nairobi'; -- 07:00 to 18:55
        v_pick := case when random() < 0.8
          then least(v_drop + (2 + random() * 7) * interval '1 hour', (v_day + time '21:45') at time zone 'Africa/Nairobi')
          else (v_day + (1 + floor(random() * 3)::int) + interval '8 hours' + floor(random() * 120) * interval '5 minutes') at time zone 'Africa/Nairobi' end;
        v_pick := date_trunc('minute', v_pick);
        v_made := least(v_drop - random() * interval '70 hours', now() - random() * interval '6 days');
        v_online := random() < 0.6;
        v_walk := not v_online and n % 2 = 0 and v_drop <= now();
        if v_walk then v_made := v_drop - interval '5 minutes'; end if; -- walk-ins are booked at the counter
        v_status := case
          when v_drop > now() then case when random() < 0.04 then 'cancelled' else 'confirmed' end
          when random() < 0.04 then 'cancelled'
          when random() < 0.04 then 'no_show'
          when v_pick > now() then 'stored'
          when v_pick > now() - interval '5 hours' and random() < 0.15 then 'stored' -- overdue
          else 'collected' end;

        insert into public.bookings (code, location_id, customer_name, phone, drop_at, pick_at, status, total, message_consent, created_at, demo, source)
        values (upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)), shop.id,
                v_names[1 + floor(random() * array_length(v_names, 1))::int] || ' ' || chr(65 + floor(random() * 26)::int) || '.',
                '+2540' || lpad(n::text, 8, '0'), v_drop, v_pick, v_status, 0, random() < 0.7, v_made, true,
                case when v_walk then 'walk_in' when n % 3 = 0 then 'web' else 'mobile' end)
        returning id into v_id;

        for k in 1 .. 1 + floor(random() * random() * 4)::int loop
          v_tag := v_tag % 400 + 1;
          insert into public.booking_bags (booking_id, bag_size_id, hourly_price, tag)
          select v_id, s.id, s.hourly_price, case when v_status in ('stored', 'collected') then 'A' || v_tag end
            from public.bag_sizes s where s.location_id = shop.id
            order by s.id offset (case when random() < 0.5 then 0 when random() < 0.7 then 1 else 2 end) limit 1;
        end loop;

        v_hours := greatest(1, ceil(extract(epoch from (v_pick - v_drop)) / 3600)::int);
        select sum(b.hourly_price), sum(s.space) into v_hourly, v_space
          from public.booking_bags b join public.bag_sizes s on s.id = b.bag_size_id where b.booking_id = v_id;
        -- never show a shop fuller than its shelves
        if public.space_peak(shop.id, v_drop, v_pick, v_id) + v_space > shop.total_space and v_status in ('stored', 'confirmed') then
          delete from public.bookings where id = v_id;
          continue;
        end if;
        v_total := v_hourly * public.charged_hours(v_hours, shop.day_hours);
        update public.bookings set total = v_total, day_hours = shop.day_hours where id = v_id;

        if v_online and v_status <> 'cancelled' then
          insert into public.payments (booking_id, amount, method, status, created_at, paid_at)
          values (v_id, v_total, 'online', 'paid', v_made, v_made);
          insert into public.events (booking_id, action, created_at) values (v_id, 'payment_paid', v_made);
        elsif v_status in ('stored', 'collected') then
          insert into public.payments (booking_id, amount, method, status, recorded_by, created_at, paid_at)
          values (v_id, v_total, 'location', 'paid', v_staff, v_made, v_drop);
          insert into public.events (booking_id, staff_id, action, created_at)
          values (v_id, null, 'pay_at_location', v_made), (v_id, v_staff, 'counter_payment', v_drop);
        elsif v_status in ('confirmed', 'no_show') then
          insert into public.payments (booking_id, amount, method, status, created_at) values (v_id, v_total, 'location', 'pending', v_made);
          insert into public.events (booking_id, action, created_at) values (v_id, 'pay_at_location', v_made);
        end if;
        if v_status = 'cancelled' then
          insert into public.events (booking_id, action, created_at) values (v_id, 'cancelled', least(v_made + interval '1 hour', now()));
          if v_online then -- paid online, then cancelled: the last few still wait for their refund
            insert into public.payments (booking_id, amount, method, status, created_at, paid_at)
            values (v_id, v_total, 'online', case when v_day >= today - 4 then 'refund_due' else 'refunded' end, v_made, v_made);
          end if;
        elsif v_status = 'no_show' then
          insert into public.events (booking_id, staff_id, action, created_at) values (v_id, v_staff, 'no_show', least(v_drop + interval '2 hours', now()));
        end if;
        if v_status in ('stored', 'collected') then
          insert into public.events (booking_id, staff_id, action, created_at) values (v_id, v_staff, 'checked_in', v_drop + interval '1 minute');
        end if;
        if v_status = 'collected' then
          insert into public.events (booking_id, staff_id, action, created_at) values (v_id, v_staff, 'checked_out', v_pick);
        end if;
      end loop;
    end loop;
  end loop;
end $$;

-- A few made-up chats with customers of the last day.
insert into public.messages (phone, booking_id, channel, kind, body, incoming, status, read_at, created_at, demo)
select c.phone, c.id, 'whatsapp', 'chat', t.body, t.incoming, case when t.incoming then 'received' else 'preview' end,
       case when t.incoming and not t.unread then now() - t.ago end, now() - t.ago, true
  from (select *, row_number() over (order by drop_at desc) as i from (
          select distinct on (customer_name) * from public.bookings
           where demo and message_consent and status = 'stored' order by customer_name, drop_at desc) d) c
  join (values
    (1, interval '42 minutes', true, false, 'Hi, is your shop near the main gate?'),
    (1, interval '40 minutes', false, false, 'Hello! Yes, about 2 minutes on foot. Look for the lime sign.'),
    (1, interval '6 minutes', true, true, 'Great. Can I pick up 30 minutes later than booked?'),
    (2, interval '3 hours', true, false, 'Is it safe to leave a laptop in my bag?'),
    (2, interval '170 minutes', false, false, 'Please keep laptops and other valuables with you.'),
    (2, interval '165 minutes', true, false, 'Okay, thank you!'),
    (3, interval '18 minutes', true, true, 'My flight is delayed. Are you open until 22:00?'),
    (4, interval '30 hours', true, false, 'Do you have space for two large bags?'),
    (4, interval '29 hours', false, false, 'Yes, we do. You can book on our website or just walk in.')
  ) as t (i, ago, incoming, unread, body) on t.i = c.i
 order by t.ago desc;

commit;

select l.city, l.name, count(*) as bookings, count(*) filter (where b.status = 'stored') as stored
  from public.bookings b join public.locations l on l.id = b.location_id where b.demo group by l.id order by l.id;
