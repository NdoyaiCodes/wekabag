-- M4: refunds kept apart from payments, with a reference and never more than was paid;
-- a payment that arrives after its shelves were taken goes to the exception status for a person to decide.
-- shortcut: payment attempts (pending, failed) still share the payments table with real payments; split them if reports need attempt history
begin;

create table public.refunds (
  id bigint generated always as identity primary key,
  payment_id bigint not null references public.payments,
  booking_id uuid not null references public.bookings,
  amount integer not null check (amount > 0),
  method text not null check (method in ('mpesa', 'airtel', 'card', 'cash', 'provider')),
  -- the M-Pesa or provider reference, so the money can be traced
  reference text not null check (length(reference) between 3 and 60),
  staff_id uuid, -- no foreign key, like audit_logs, so the history outlives staff records
  created_at timestamptz not null default now()
);
alter table public.refunds enable row level security;
create index refunds_booking on public.refunds (booking_id);
create index refunds_payment on public.refunds (payment_id);
create trigger refunds_no_change before update or delete on public.refunds for each row execute function public.audit_is_append_only();
create trigger refunds_no_truncate before truncate on public.refunds for each statement execute function public.audit_is_append_only();

-- A payment can never be refunded for more than it brought in.
create function public.refund_fits() returns trigger language plpgsql set search_path = '' as $$
declare v_paid int; v_back int;
begin
  select amount into v_paid from public.payments where id = new.payment_id for update;
  select coalesce(sum(amount), 0) into v_back from public.refunds where payment_id = new.payment_id;
  if v_back + new.amount > v_paid then
    raise exception 'refund of % is more than the % left on payment %', new.amount, v_paid - v_back, new.payment_id using errcode = '23514';
  end if;
  return new;
end $$;
create trigger refunds_fit before insert on public.refunds for each row execute function public.refund_fits();

-- Refunds marked before M4 had no reference.
insert into public.refunds (payment_id, booking_id, amount, method, reference, created_at)
select id, booking_id, amount, case when method in ('mpesa', 'airtel', 'card') then method else 'mpesa' end, 'before-M4', coalesce(paid_at, created_at)
  from public.payments where status = 'refunded';

-- The owner has sent the money back: one refund row per payment owed, with how it was sent and its reference.
drop function public.mark_refunded(uuid, uuid, int);
drop function public.mark_refunded_core(uuid, uuid, int);
create function public.mark_refunded_core(p_booking uuid, p_staff uuid, p_amount int, p_method text, p_reference text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_due int; bk public.bookings;
begin
  select * into bk from public.bookings where id = p_booking for update;
  select coalesce(sum(amount), 0) into v_due from public.payments where booking_id = p_booking and status = 'refund_due';
  if v_due = 0 or v_due is distinct from p_amount then return jsonb_build_object('error', 'changed'); end if;
  if p_method not in ('mpesa', 'airtel', 'card', 'cash') or length(trim(coalesce(p_reference, ''))) not between 3 and 60 then
    return jsonb_build_object('error', 'reference');
  end if;
  insert into public.refunds (payment_id, booking_id, amount, method, reference, staff_id)
  select id, p_booking, amount, p_method, trim(p_reference), p_staff from public.payments where booking_id = p_booking and status = 'refund_due';
  update public.payments set status = 'refunded' where booking_id = p_booking and status = 'refund_due';
  -- a late payment with no room left is settled once the money is back
  if bk.status = 'exception' then update public.bookings set status = 'cancelled' where id = p_booking; end if;
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, 'refunded');
  return jsonb_build_object('ok', true);
end $$;
create function public.mark_refunded(p_booking uuid, p_staff uuid, p_amount int, p_method text, p_reference text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare loc int := public.booking_location(p_booking); was jsonb := public.booking_state(p_booking); r jsonb;
begin
  perform public.need(p_staff, 'booking.refund', loc);
  r := public.mark_refunded_core(p_booking, p_staff, p_amount, p_method, p_reference);
  perform public.audit(p_staff, 'booking.refund', loc, p_booking::text, was, public.booking_state(p_booking));
  return r;
end $$;

-- Same as before, except: a provider reversal writes a refund row, and money that arrives after the
-- shelves were taken puts the booking in 'exception' (not 'expired') so the owner sees it and decides.
create or replace function public.record_payment(p_ref text, p_outcome text, p_method text)
returns text language plpgsql set search_path = '' as $$
declare
  pay public.payments; bk public.bookings; v_loc int; v_result text := 'paid'; v_back int;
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
      select coalesce(sum(amount), 0) into v_back from public.refunds where payment_id = pay.id;
      if pay.status in ('paid', 'refund_due') and pay.amount > v_back then
        insert into public.refunds (payment_id, booking_id, amount, method, reference)
        values (pay.id, bk.id, pay.amount - v_back, 'provider', left(p_ref, 60));
      end if;
      update public.payments set status = 'refunded' where id = pay.id;
      insert into public.events (booking_id, action) values (bk.id, 'payment_reversed');
    end if;
    return 'refunded';
  end if;
  if p_outcome not in ('paid', 'mismatch') then return pay.status; end if;
  -- a repeated notice for money already counted changes nothing
  if pay.status in ('paid', 'refund_due', 'refunded') then return pay.status; end if;

  if p_outcome = 'mismatch' or bk.status in ('cancelled', 'no_show', 'collected', 'exception')
     or (bk.status not in ('expired', 'held') and (public.booking_owed(bk.id) ->> 'owed')::int < pay.amount)
     or (bk.status = 'expired' and exists (select 1 from public.payments p where p.booking_id = bk.id and p.status = 'paid')) then
    v_result := 'refund_due';
  elsif bk.status in ('held', 'expired') then
    if (bk.status = 'held' and bk.hold_expires_at > now())
       or not public.room_short(v_loc, bk.drop_at, bk.pick_at, public.bags_of(bk.id), bk.id) then
      update public.bookings set status = 'confirmed' where id = bk.id;
    else
      update public.bookings set status = 'exception' where id = bk.id;
      insert into public.events (booking_id, action) values (bk.id, 'paid_too_late');
      v_result := 'refund_due';
    end if;
  end if;

  update public.payments set status = v_result,
         method = case when p_method in ('mpesa', 'card') then p_method else method end
   where id = pay.id;
  insert into public.events (booking_id, action) values (bk.id, 'payment_' || v_result);
  return v_result;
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
