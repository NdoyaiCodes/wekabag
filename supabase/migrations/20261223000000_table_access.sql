-- The server's key gets exactly the table access it needs on the tables added since M1.
-- Supabase gives new tables no automatic access, so without this the server could not read or write them.
-- The public roles get nothing; the history tables can only be read and added to.
begin;

revoke all on public.business_settings, public.location_hour_exceptions, public.staff_locations, public.audit_logs,
  public.refunds, public.customers, public.login_codes, public.customer_logins, public.custody_events,
  public.incidents, public.incident_photos from anon, authenticated, service_role;

grant select, update on public.business_settings to service_role;
grant select, insert, update, delete on public.location_hour_exceptions, public.staff_locations,
  public.customers, public.login_codes, public.customer_logins to service_role;
grant select, insert, update on public.incidents to service_role;
grant select, insert on public.audit_logs, public.refunds, public.custody_events, public.incident_photos to service_role;

commit;
