-- Removes the static seed and pauses the simulator. Simulated custody records are immutable and stay linked to their bookings.
begin;
update public.demo_simulation_runs
   set status = 'paused', completed_at = coalesce(completed_at, now())
 where status = 'running';
delete from public.events e using public.bookings b
 where b.id = e.booking_id and b.demo and b.demo_simulation_run_id is null;
delete from public.payments p using public.bookings b
 where b.id = p.booking_id and b.demo and b.demo_simulation_run_id is null;
delete from public.messages m using public.bookings b
 where m.booking_id = b.id and m.demo and b.demo_simulation_run_id is null;
delete from public.bookings where demo and demo_simulation_run_id is null;
commit;
