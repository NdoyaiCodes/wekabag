-- M5: optional customer accounts (phone and WhatsApp code, then a password if they want), and the D2 cancellation rule.
-- Codes and passwords are hashed in the app before they reach the database; only hashes are stored.
begin;

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique check (phone ~ '^\+\d{9,15}$'),
  name text check (length(name) <= 100),
  id_type text check (id_type in ('national_id', 'passport', 'other')),
  password_hash text check (length(password_hash) <= 200),
  session_version integer not null default 1, -- raised to sign out every device
  created_at timestamptz not null default now()
);
alter table public.customers enable row level security;

create table public.login_codes (
  id bigint generated always as identity primary key,
  phone text not null,
  code_hash text not null,
  tries smallint not null default 0,
  expires_at timestamptz not null default now() + interval '10 minutes',
  used_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.login_codes enable row level security;
create index login_codes_phone on public.login_codes (phone, created_at desc);

-- A new code for this phone. At most 3 in 15 minutes; any older code stops working.
create function public.start_code(p_phone text, p_hash text) returns jsonb
language plpgsql set search_path = '' as $$
begin
  if p_phone !~ '^\+\d{9,15}$' then return jsonb_build_object('error', 'phone'); end if;
  perform pg_advisory_xact_lock(hashtext('code:' || p_phone));
  if (select count(*) from public.login_codes where phone = p_phone and created_at > now() - interval '15 minutes') >= 3 then
    return jsonb_build_object('error', 'slow_down');
  end if;
  update public.login_codes set used_at = now() where phone = p_phone and used_at is null;
  insert into public.login_codes (phone, code_hash) values (p_phone, p_hash);
  delete from public.login_codes where created_at < now() - interval '1 day';
  return jsonb_build_object('ok', true);
end $$;

-- Checks a code: right once, within 10 minutes, at most 5 tries. Returns the customer, made on first sign-in.
create function public.use_code(p_phone text, p_hash text) returns jsonb
language plpgsql set search_path = '' as $$
declare c public.login_codes; v_id uuid; v_version int;
begin
  select * into c from public.login_codes
   where phone = p_phone and used_at is null and expires_at > now() order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('error', 'expired'); end if;
  if c.tries >= 5 then
    update public.login_codes set used_at = now() where id = c.id;
    return jsonb_build_object('error', 'expired');
  end if;
  update public.login_codes set tries = tries + 1 where id = c.id;
  if c.code_hash <> p_hash then return jsonb_build_object('error', 'wrong'); end if;
  update public.login_codes set used_at = now() where id = c.id;
  insert into public.customers (phone) values (p_phone) on conflict (phone) do nothing;
  select id, session_version into v_id, v_version from public.customers where phone = p_phone;
  return jsonb_build_object('id', v_id, 'version', v_version);
end $$;

create function public.save_customer(p_customer uuid, p_name text, p_id_type text) returns boolean
language sql set search_path = '' as $$
  update public.customers set name = nullif(left(trim(p_name), 100), ''),
    id_type = case when p_id_type in ('national_id', 'passport', 'other') then p_id_type end
  where id = p_customer returning true
$$;

-- null removes the password; either way every other device is signed out
create function public.set_customer_password(p_customer uuid, p_hash text) returns integer
language sql set search_path = '' as $$
  update public.customers set password_hash = p_hash, session_version = session_version + 1 where id = p_customer returning session_version
$$;

create function public.sign_out_customer(p_customer uuid) returns boolean
language sql set search_path = '' as $$
  update public.customers set session_version = session_version + 1 where id = p_customer returning true
$$;

-- Deleting an account removes the customer record; bookings stay for the business's records (see privacy page).
create function public.delete_customer(p_customer uuid) returns boolean
language sql set search_path = '' as $$
  delete from public.login_codes where phone = (select phone from public.customers where id = p_customer);
  delete from public.customers where id = p_customer returning true;
$$;

-- D2: a customer cancelling in the last hour before drop-off keeps 50 KSh back; earlier, everything comes back.
-- The fee is split off the largest payment into its own paid row, so refunds and reports stay plain sums.
create or replace function public.cancel_booking_core(p_booking uuid, p_staff uuid default null) returns jsonb
language plpgsql set search_path = '' as $$
declare bk public.bookings; pay public.payments; v_fee int := 0;
begin
  select * into bk from public.bookings where id = p_booking for update;
  if bk.status is null or bk.status not in ('held', 'confirmed') then return jsonb_build_object('error', 'cannot_change'); end if;
  if p_staff is null and now() > bk.drop_at then return jsonb_build_object('error', 'started'); end if;
  update public.bookings set status = 'cancelled' where id = p_booking;
  update public.payments set status = 'refund_due' where booking_id = p_booking and status = 'paid';
  if p_staff is null and now() > bk.drop_at - interval '1 hour' then
    select * into pay from public.payments where booking_id = p_booking and status = 'refund_due' order by amount desc limit 1 for update;
    if found and pay.amount <= 50 then
      v_fee := pay.amount;
      update public.payments set status = 'paid' where id = pay.id; -- all of it is the fee
    elsif found then
      v_fee := 50;
      update public.payments set amount = amount - 50 where id = pay.id;
      insert into public.payments (booking_id, amount, method, status, paid_at, recorded_by) values (p_booking, 50, pay.method, 'paid', now(), null);
    end if;
  end if;
  update public.payments set status = 'failed' where booking_id = p_booking and status = 'pending' and method = 'location';
  insert into public.events (booking_id, staff_id, action) values (p_booking, p_staff, case when v_fee > 0 then 'cancelled_late' else 'cancelled' end);
  return jsonb_build_object('ok', true, 'fee', v_fee);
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
