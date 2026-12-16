-- WhatsApp chats with customers, and where each booking was made.
begin;

-- Where a booking came from: the website on a computer, the website on a phone, or the counter.
alter table public.bookings add column source text not null default 'web' check (source in ('web', 'mobile', 'walk_in'));

create function public.hold_from(p_source text, p_location int, p_drop timestamptz, p_pick timestamptz, p_bags jsonb,
  p_name text, p_phone text, p_email text, p_consent boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare v_made jsonb := public.create_hold(p_location, p_drop, p_pick, p_bags, p_name, p_phone, p_email, p_consent);
begin
  if v_made ? 'id' then update public.bookings set source = p_source where id = (v_made ->> 'id')::uuid; end if;
  return v_made;
end $$;

-- A chat belongs to a phone number, so people without a booking can write too.
alter table public.messages
  alter column booking_id drop not null,
  add column phone text check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column incoming boolean not null default false,
  add column sender_name text check (char_length(sender_name) <= 100), -- the name on their WhatsApp profile
  add column wa_id text unique,       -- WhatsApp's own number for the message; stops repeats
  add column staff_id uuid references public.staff on delete set null,
  add column read_at timestamptz,
  add column demo boolean not null default false,
  add constraint messages_body_check check (char_length(body) between 1 and 4096),
  drop constraint messages_status_check,
  -- preview: saved and shown, but deliberately not sent (demo)
  add constraint messages_status_check check (status in ('queued', 'sent', 'delivered', 'read', 'failed', 'received', 'preview'));
create index on public.messages (phone, id desc);
create index on public.messages (staff_id);
create index on public.messages (id) where incoming and read_at is null;

-- One line per customer: their newest message, how many are unread, and when they last wrote.
create function public.inbox() returns table (phone text, name text, code text, body text, incoming boolean,
  status text, at timestamptz, last_in timestamptz, unread int)
language sql stable set search_path = '' as $$
  select m.phone, coalesce(b.customer_name, s.sender_name, m.phone), b.code, left(m.body, 120), m.incoming, m.status, m.created_at,
         s.last_in, s.unread
    from (select distinct on (x.phone) x.* from public.messages x where x.phone is not null order by x.phone, x.id desc) m
    cross join lateral (
      select max(y.created_at) filter (where y.incoming) as last_in,
             (count(*) filter (where y.incoming and y.read_at is null))::int as unread,
             (array_agg(y.sender_name order by y.id desc) filter (where y.sender_name is not null))[1] as sender_name
        from public.messages y where y.phone = m.phone) s
    left join lateral (select k.customer_name, k.code from public.bookings k where k.phone = m.phone order by k.created_at desc limit 1) b on true
   order by m.id desc limit 100
$$;

-- Staff may write to someone who agreed to messages or wrote first, and WhatsApp only
-- allows free text within 24 hours of the customer's last message.
create function public.add_reply(p_phone text, p_staff uuid, p_body text, p_send boolean) returns jsonb
language plpgsql set search_path = '' as $$
declare v_last timestamptz; v_id bigint;
begin
  select max(created_at) into v_last from public.messages where phone = p_phone and incoming;
  if v_last is null and not exists (select 1 from public.bookings where phone = p_phone and message_consent) then
    return jsonb_build_object('error', 'no_consent');
  end if;
  if v_last is null or v_last < now() - interval '24 hours' then return jsonb_build_object('error', 'closed'); end if;
  insert into public.messages (phone, staff_id, channel, kind, body, status, booking_id)
  values (p_phone, p_staff, 'whatsapp', 'chat', p_body, case when p_send then 'queued' else 'preview' end,
          (select id from public.bookings where phone = p_phone order by created_at desc limit 1))
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;

create function public.reply_sent(p_id bigint, p_wa text) returns boolean
language sql set search_path = '' as $$
  update public.messages set wa_id = p_wa, attempts = attempts + 1, status = case when p_wa is null then 'failed' else 'sent' end
   where id = p_id and status = 'queued' returning true
$$;

-- Delivery news can arrive twice or out of order: it only ever moves forward.
create function public.message_news(p_wa text, p_status text) returns boolean
language sql set search_path = '' as $$
  update public.messages set status = p_status
   where wa_id = p_wa and not incoming and p_status in ('delivered', 'read', 'failed')
     and case status when 'sent' then true when 'delivered' then p_status = 'read' else false end
  returning true
$$;

create function public.receive_message(p_phone text, p_name text, p_body text, p_wa text) returns boolean
language sql set search_path = '' as $$
  insert into public.messages (phone, sender_name, body, wa_id, incoming, channel, kind, status, booking_id)
  values (p_phone, nullif(left(p_name, 100), ''), left(p_body, 4096), p_wa, true, 'whatsapp', 'chat', 'received',
          (select id from public.bookings where phone = p_phone order by created_at desc limit 1))
  on conflict (wa_id) do nothing returning true
$$;

create function public.read_chat(p_phone text) returns boolean
language sql set search_path = '' as $$
  with seen as (update public.messages set read_at = now() where phone = p_phone and incoming and read_at is null returning 1)
  select exists (select 1 from seen)
$$;

revoke execute on function public.hold_from(text, int, timestamptz, timestamptz, jsonb, text, text, text, boolean), public.inbox(),
  public.add_reply(text, uuid, text, boolean), public.reply_sent(bigint, text), public.message_news(text, text),
  public.receive_message(text, text, text, text), public.read_chat(text) from public, anon, authenticated;
grant execute on function public.hold_from(text, int, timestamptz, timestamptz, jsonb, text, text, text, boolean), public.inbox(),
  public.add_reply(text, uuid, text, boolean), public.reply_sent(bigint, text), public.message_news(text, text),
  public.receive_message(text, text, text, text), public.read_chat(text) to service_role;

commit;
