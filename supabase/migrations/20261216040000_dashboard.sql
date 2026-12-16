-- Dashboard: cities and locations, a daily takings goal, and the moment money was actually received.
begin;

alter table public.locations
  add column daily_goal integer check (daily_goal > 0),
  add column city text not null default 'Nairobi',
  add column address text not null default '',
  add column landmark text not null default '', -- what the map link points to
  add column directions text not null default '';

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
update public.locations set name = 'Nairobi CBD', address = 'Moi Avenue', landmark = 'Kenya National Archives',
  directions = 'From the National Archives, walk north on Moi Avenue for 2 minutes. Look for the lime sign on your right.'
 where id = 1;
insert into public.locations (city, name, total_space, daily_goal, address, landmark, directions) values
  ('Nairobi', 'Westlands', 36, 8000, 'Karuna Road', 'Sarit Centre',
   'Leave Sarit Centre by the main gate and turn left. The shop is 100 metres along, next to the taxi stand.'),
  ('Nairobi', 'Nairobi Airport', 48, 10500, 'Airport North Road', 'Jomo Kenyatta International Airport',
   'From Arrivals, follow the signs to the car park. The shop is by the pay station on the ground floor.'),
  ('Mombasa', 'Old Town', 32, 7000, 'Nkrumah Road', 'Fort Jesus',
   'Face away from the Fort Jesus entrance and walk up Nkrumah Road for 3 minutes. The shop is on the left.'),
  ('Mombasa', 'Moi Avenue', 40, 9000, 'Moi Avenue', 'Mombasa Tusks',
   'Walk under the tusks towards the city centre. The shop is on the second corner, above street level.'),
  ('Mombasa', 'Nyali', 28, 6000, 'Links Road', 'City Mall Nyali',
   'From the mall entrance, cross Links Road at the lights. The shop is beside the matatu stage.'),
  ('Kisumu', 'Kisumu Town', 30, 6500, 'Oginga Odinga Street', 'Jubilee Market Kisumu',
   'From the market, walk towards the lake along Oginga Odinga Street for 5 minutes. The shop is on the right.'),
  ('Kisumu', 'Dunga Beach', 20, 4500, 'Dunga Road', 'Dunga Beach',
   'Follow the road to the beach car park. The shop is the first door before the boat launch.'),
  ('Eldoret', 'Eldoret Town', 28, 6000, 'Uganda Road', 'Zion Mall Eldoret',
   'Leave Zion Mall and turn right on Uganda Road. The shop is 2 minutes along, before the roundabout.'),
  ('Eldoret', 'Eldoret Airport', 20, 4500, 'Kisumu Road', 'Eldoret International Airport',
   'Come out of Arrivals and turn left. The shop is at the end of the covered walkway.');
insert into public.bag_sizes (location_id, name, daily_price, space)
select l.id, size.name, size.price, size.space
from public.locations l,
  (values ('Small', 200, 1), ('Medium', 350, 1), ('Large', 500, 2)) as size (name, price, space)
where l.id <> 1;

revoke execute on function public.stamp_paid(), public.set_daily_goal(smallint, integer) from public, anon, authenticated;
grant execute on function public.set_daily_goal(smallint, integer) to service_role;

commit;
