-- Clean start: Wekabag begins with one shop and no bookings.
-- Already run on the live database on 2026-12-22, after a full backup (kept off GitHub in backups/).
-- Safe to run again: it only removes practice bookings and the other demo shops.
begin;

delete from public.payments;
delete from public.events;
delete from public.messages;
delete from public.booking_bags;
delete from public.bookings;
delete from public.rate_hits;
delete from public.bag_sizes where location_id <> (select id from public.locations where name = 'Nairobi CBD');
delete from public.locations where name <> 'Nairobi CBD';

commit;
