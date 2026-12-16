-- Wekabag foundations: Tier 1 tables and demo data.
-- Visitors get no access at all. Only the app server (service_role) can use these tables.
begin;

-- New functions are not callable by visitors unless we say so.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create table public.locations (
  id smallint generated always as identity primary key,
  name text not null,
  total_space integer not null check (total_space > 0),
  opens_at time not null default '07:00',
  closes_at time not null default '22:00' check (closes_at > opens_at),
  closed_weekdays smallint[] not null default '{}'
);

create table public.bag_sizes (
  id smallint generated always as identity primary key,
  location_id smallint not null references public.locations,
  name text not null,
  daily_price integer not null check (daily_price >= 0),
  space smallint not null check (space > 0),
  unique (location_id, name)
);

create table public.staff (
  user_id uuid primary key references auth.users on delete cascade,
  name text not null,
  role text not null check (role in ('staff', 'owner'))
);

create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  location_id smallint not null references public.locations,
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text check (char_length(email) <= 254),
  language text not null default 'en' check (language in ('en', 'sw')),
  drop_at timestamptz not null,
  pick_at timestamptz not null check (pick_at > drop_at),
  status text not null default 'held'
    check (status in ('held', 'confirmed', 'stored', 'collected', 'expired', 'cancelled', 'no_show')),
  total integer not null check (total >= 0),
  hold_expires_at timestamptz,
  link_version integer not null default 1,
  message_consent boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.bookings (location_id, drop_at);

create table public.booking_bags (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings on delete cascade,
  bag_size_id smallint not null references public.bag_sizes,
  daily_price integer not null check (daily_price >= 0),
  tag text,
  slot text,
  condition_note text,
  photo_path text
);
create index on public.booking_bags (booking_id);
create index on public.booking_bags (bag_size_id);

create table public.payments (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings,
  amount integer not null check (amount <> 0),
  method text not null check (method in ('mpesa', 'card', 'location')),
  status text not null check (status in ('pending', 'paid', 'failed', 'refund_due', 'refunded')),
  provider_ref text unique,
  recorded_by uuid references public.staff,
  created_at timestamptz not null default now()
);
create index on public.payments (booking_id);
create index on public.payments (recorded_by);

create table public.messages (
  id bigint generated always as identity primary key,
  booking_id uuid not null references public.bookings on delete cascade,
  channel text not null check (channel in ('whatsapp', 'email')),
  kind text not null,
  body text not null,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts smallint not null default 0,
  created_at timestamptz not null default now()
);
create index on public.messages (booking_id);

create table public.events (
  id bigint generated always as identity primary key,
  booking_id uuid references public.bookings,
  staff_id uuid references public.staff,
  action text not null,
  created_at timestamptz not null default now()
);
create index on public.events (booking_id);
create index on public.events (staff_id);

-- Row level security on, with no rules: nobody but the server gets rows.
alter table public.locations enable row level security;
alter table public.bag_sizes enable row level security;
alter table public.staff enable row level security;
alter table public.bookings enable row level security;
alter table public.booking_bags enable row level security;
alter table public.payments enable row level security;
alter table public.messages enable row level security;
alter table public.events enable row level security;

revoke all on public.locations, public.bag_sizes, public.staff, public.bookings,
  public.booking_bags, public.payments, public.messages, public.events
  from anon, authenticated, service_role;

-- The server gets only what it needs. Payments and events can never be deleted by the app.
grant select, insert, update on public.locations, public.bag_sizes, public.staff,
  public.bookings, public.payments, public.messages to service_role;
grant select, insert, update, delete on public.booking_bags to service_role;
grant select, insert on public.events to service_role;

-- Invented demo data.
insert into public.locations (name, total_space) values ('Wekabag Demo Shop', 40);
insert into public.bag_sizes (location_id, name, daily_price, space)
select id, size.name, size.price, size.space
from public.locations,
  (values ('Small', 200, 1), ('Medium', 350, 1), ('Large', 500, 2)) as size (name, price, space);

commit;
