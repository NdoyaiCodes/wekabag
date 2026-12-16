-- Clears every made-up booking. Run this before taking real customers.
begin;
delete from public.events e using public.bookings b where b.id = e.booking_id and b.demo;
delete from public.payments p using public.bookings b where b.id = p.booking_id and b.demo;
delete from public.messages where demo;
delete from public.bookings where demo; -- bags and their messages go with them
commit;
