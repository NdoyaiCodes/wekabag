-- Wekabag starts with one shop. This removes the other demo shops and all their demo bookings.
-- It deletes data, so it is a separate step: apply it only when that is wanted.
begin;

delete from public.bookings where location_id <> (select id from public.locations where name = 'Nairobi CBD');
delete from public.bag_sizes where location_id <> (select id from public.locations where name = 'Nairobi CBD');
delete from public.locations where name <> 'Nairobi CBD';

commit;
