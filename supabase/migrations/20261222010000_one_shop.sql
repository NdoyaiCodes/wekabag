-- Clean start: Wekabag begins with one shop and no bookings.
-- Already run on the live database on 2026-12-22, after a full backup (kept off GitHub in backups/).
-- Safe to run again: it only removes practice bookings and the other demo shops, and only before real use (see the guard).
begin;

-- Guard: never again once real use has begun. If a later migration's table already exists, or any booking
-- was made after the clean start (2026-12-22 18:00 UTC), this does nothing, so replaying it can't wipe real bookings.
do $$
begin
  if to_regclass('public.business_settings') is not null
     or exists (select 1 from public.bookings where created_at >= '2026-12-22 18:00:00+00') then
    raise notice 'clean start skipped: real data may exist';
    return;
  end if;
  delete from public.payments;
  delete from public.events;
  delete from public.messages;
  delete from public.booking_bags;
  delete from public.bookings;
  delete from public.rate_hits;
  delete from public.bag_sizes where location_id <> (select id from public.locations where name = 'Nairobi CBD');
  delete from public.locations where name <> 'Nairobi CBD';
end $$;

commit;
