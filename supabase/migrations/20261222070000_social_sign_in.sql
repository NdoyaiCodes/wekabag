-- Customers may also sign in with Google or Apple. The phone stays the way bookings are found,
-- so an account made with Google or Apple confirms a phone (WhatsApp code) before it shows bookings.
begin;

alter table public.customers alter column phone drop not null,
  add column email text check (length(email) <= 254);

create table public.customer_logins (
  provider text not null check (provider in ('google', 'apple')),
  subject text not null check (length(subject) between 1 and 255), -- the provider's own id for this person, never reused
  customer_id uuid not null references public.customers on delete cascade,
  email text check (length(email) <= 254),
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
alter table public.customer_logins enable row level security;
create index customer_logins_customer on public.customer_logins (customer_id);

-- Checks a code: 'ok' once, within 10 minutes, at most 5 tries; otherwise 'wrong' or 'expired'.
create function public.take_code(p_phone text, p_hash text) returns text
language plpgsql set search_path = '' as $$
declare c public.login_codes;
begin
  select * into c from public.login_codes
   where phone = p_phone and used_at is null and expires_at > now() order by created_at desc limit 1 for update;
  if not found then return 'expired'; end if;
  if c.tries >= 5 then
    update public.login_codes set used_at = now() where id = c.id;
    return 'expired';
  end if;
  update public.login_codes set tries = tries + 1 where id = c.id;
  if c.code_hash <> p_hash then return 'wrong'; end if;
  update public.login_codes set used_at = now() where id = c.id;
  return 'ok';
end $$;

create or replace function public.use_code(p_phone text, p_hash text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_check text := public.take_code(p_phone, p_hash); v_id uuid; v_version int;
begin
  if v_check <> 'ok' then return jsonb_build_object('error', v_check); end if;
  insert into public.customers (phone) values (p_phone) on conflict (phone) do nothing;
  select id, session_version into v_id, v_version from public.customers where phone = p_phone;
  return jsonb_build_object('id', v_id, 'version', v_version);
end $$;

-- Signed in with Google or Apple: the same person always gets the same account.
create function public.oauth_customer(p_provider text, p_subject text, p_email text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_id uuid; v_version int;
begin
  perform pg_advisory_xact_lock(hashtext('oauth:' || p_provider || ':' || p_subject));
  select customer_id into v_id from public.customer_logins where provider = p_provider and subject = p_subject;
  if not found then
    insert into public.customers (email) values (nullif(left(p_email, 254), '')) returning id into v_id;
    insert into public.customer_logins (provider, subject, customer_id, email) values (p_provider, p_subject, v_id, nullif(left(p_email, 254), ''));
  end if;
  select session_version into v_version from public.customers where id = v_id;
  return jsonb_build_object('id', v_id, 'version', v_version);
end $$;

-- Confirms a phone for a Google or Apple account. If that phone already has an account,
-- the Google or Apple sign-in moves to it and the empty account goes, so there is one account per phone.
create function public.link_phone(p_customer uuid, p_phone text, p_hash text) returns jsonb
language plpgsql set search_path = '' as $$
declare v_check text; v_other uuid; v_version int;
begin
  if (select phone from public.customers where id = p_customer) is not null then return jsonb_build_object('error', 'has_phone'); end if;
  v_check := public.take_code(p_phone, p_hash);
  if v_check <> 'ok' then return jsonb_build_object('error', v_check); end if;
  select id into v_other from public.customers where phone = p_phone;
  if v_other is null then
    update public.customers set phone = p_phone where id = p_customer;
    v_other := p_customer;
  else
    update public.customer_logins set customer_id = v_other where customer_id = p_customer;
    delete from public.customers where id = p_customer;
  end if;
  select session_version into v_version from public.customers where id = v_other;
  return jsonb_build_object('id', v_other, 'version', v_version);
end $$;

create or replace function public.delete_customer(p_customer uuid) returns boolean
language sql set search_path = '' as $$
  delete from public.login_codes where phone = (select phone from public.customers where id = p_customer);
  delete from public.customers where id = p_customer returning true; -- its Google and Apple links go with it
$$;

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
