-- M7: retry a failed message, and delete a customer's personal details on request.
begin;

-- 1. A failed message can go back in the queue, at most 5 tries in all. Owner only.
create function public.retry_message_core(p_id bigint) returns jsonb
language plpgsql set search_path = '' as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_id for update;
  if not found or m.incoming then return jsonb_build_object('error', 'missing'); end if;
  if m.status <> 'failed' then return jsonb_build_object('error', 'not_failed'); end if;
  if m.attempts >= 5 then return jsonb_build_object('error', 'too_many'); end if;
  update public.messages set status = 'queued' where id = p_id;
  return jsonb_build_object('ok', true, 'phone', m.phone, 'body', m.body);
end $$;
create function public.retry_message(p_staff uuid, p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.need(p_staff, 'message.retry', null);
  r := public.retry_message_core(p_id);
  if r ? 'ok' then perform public.audit(p_staff, 'message.retry', null, 'message:' || p_id, null, null); end if;
  return r;
end $$;

-- 2. Forgetting a customer. Bookings stay for the accounts, without name, phone or email.
-- Not while they have bags with us, a booking still to come, or money owed back to them.
alter table public.bookings alter column phone drop not null;

create function public.forget_customer_core(p_phone text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_count int;
begin
  if p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$' then return jsonb_build_object('error', 'phone'); end if;
  if exists (select 1 from public.bookings where phone = p_phone and status in ('held', 'confirmed', 'stored')) then
    return jsonb_build_object('error', 'open');
  end if;
  if exists (select 1 from public.payments p join public.bookings b on b.id = p.booking_id where b.phone = p_phone and p.status = 'refund_due') then
    return jsonb_build_object('error', 'refund');
  end if;
  update public.bookings set customer_name = 'Deleted customer', phone = null, email = null, message_consent = false
   where phone = p_phone;
  get diagnostics v_count = row_count;
  delete from public.messages where phone = p_phone;
  delete from public.login_codes where phone = p_phone;
  delete from public.customers where phone = p_phone; -- their sign-ins go with it
  return jsonb_build_object('ok', true, 'bookings', v_count);
end $$;
create function public.forget_customer(p_staff uuid, p_phone text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.need(p_staff, 'customer.forget', null);
  r := public.forget_customer_core(p_phone);
  -- no phone number in the history: only that it happened and how many bookings
  if r ? 'ok' then perform public.audit(p_staff, 'customer.forget', null, null, null, jsonb_build_object('bookings', r -> 'bookings')); end if;
  return r;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like '%\_core' loop
    execute format('revoke execute on function %s from service_role', f);
  end loop;
end $$;

commit;
