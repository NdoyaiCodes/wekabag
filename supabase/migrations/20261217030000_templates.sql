-- The messages a customer gets at each step, written by the owner. One per step is the one in use.
begin;

create table public.message_templates (
  id int generated always as identity primary key,
  step text not null check (step in ('booked', 'arriving', 'stored', 'pickup', 'late', 'collected')),
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 1000),
  chosen boolean not null default false
);
create unique index on public.message_templates (step) where chosen;
alter table public.message_templates enable row level security;
revoke all on public.message_templates from anon, authenticated, service_role;
grant select, insert, update, delete on public.message_templates to service_role;

-- {words} are filled in for each booking; a line whose detail is missing is left out.
insert into public.message_templates (step, chosen, name, body) values
('booked', true, 'Full details', E'Hello {name}, your booking with Wekabag (demo) is confirmed.\n\nBooking code: {code}\nDrop-off: {dropoff}\nPick-up: {pickup}\nBags: {bags}\nPaid: {paid}\nStill to pay: {owed}\nWhere: {branch}, {address}\nYour ticket: {ticket}\n\nSee you soon!\n{staff}, {branch} branch, Wekabag'),
('booked', false, 'Short', E'Hi {name}, you are booked in at Wekabag (demo) {branch} for {dropoff}. Your code is {code}.\nYour ticket: {ticket}'),
('booked', false, 'Warm welcome', E'Karibu {name}! Thank you for booking with Wekabag (demo).\n\nBring your bags to {address} on {dropoff} and show this code: {code}\nYour ticket: {ticket}\n\nAny questions? Just reply here.\n{staff}, Wekabag'),
('arriving', true, 'Friendly reminder', E'Hello {name}, a reminder that your drop-off at Wekabag (demo) is {dropoff}.\n\nWhere: {branch}, {address}\nBooking code: {code}\nStill to pay: {owed}\nYour ticket: {ticket}\n\nSee you soon!\n{staff}, Wekabag'),
('arriving', false, 'Short', E'Hi {name}, your space at Wekabag (demo) {branch} is ready for {dropoff}. Show code {code} at the counter.'),
('arriving', false, 'Running late?', E'Hello {name}, your bags are expected at {dropoff}. Running late? Reply here and your space will be looked after.\n\nOpen: {hours}\n{staff}, {branch} branch, Wekabag (demo)'),
('stored', true, 'Full receipt', E'Hello {name}, your bags are safely checked in at Wekabag (demo).\n\nBooking code: {code}\nBags: {bags}\nPick-up: {pickup}\nPaid: {paid}\nOpen: {hours}\nYour ticket: {ticket}\n\nThank you for trusting me with your bags. Enjoy your day!\n{staff}, {branch} branch, Wekabag'),
('stored', false, 'Short', E'Hi {name}, your bags are safe at Wekabag (demo) {branch}: {bags}. Collect them by {pickup} with code {code}.\nYour ticket: {ticket}'),
('stored', false, 'Explore the city', E'All set, {name}! Your bags are resting at Wekabag (demo), so go and enjoy the city.\n\nPick-up: {pickup}\nBooking code: {code}\nYour ticket: {ticket}\n\nNeed more time? Reply here.\n{staff}, {branch} branch'),
('pickup', true, 'Friendly reminder', E'Hello {name}, your bags are ready when you are. Pick-up is {pickup} at Wekabag (demo) {branch}.\n\nBooking code: {code}\nStill to pay: {owed}\nOpen: {hours}\nYour ticket: {ticket}\n\n{staff}, Wekabag'),
('pickup', false, 'Short', E'Hi {name}, pick-up time for your bags is {pickup}. Show code {code} at {branch}. Wekabag (demo)'),
('pickup', false, 'Need more time?', E'Hello {name}, your pick-up is coming up: {pickup}.\n\nNeed a little longer? Reply here before then. After that, each started hour is charged.\n{staff}, {branch} branch, Wekabag (demo)'),
('late', true, 'Gentle', E'Hello {name}, your bags are still safe at Wekabag (demo) {branch}. Pick-up was {pickup}.\n\nTo pay now: {owed}\nOpen: {hours}\nYour ticket: {ticket}\n\nReply here and tell me when you are coming.\n{staff}, Wekabag'),
('late', false, 'Short', E'Hi {name}, your bags were due for pick-up {pickup}. Wekabag (demo) {branch} is open {hours}. A late charge may apply.'),
('late', false, 'Last call today', E'Hello {name}, your bags have not been collected yet. They were due {pickup}.\n\nTo pay now: {owed}\nEvery started hour adds to this, so please come as soon as you can, or reply here.\n{staff}, {branch} branch, Wekabag (demo)'),
('collected', true, 'Thank you', E'Thank you, {name}! Your bags are back with you. I hope Wekabag (demo) made your day lighter.\n\nSafe travels,\n{staff}, {branch} branch'),
('collected', false, 'Ask for feedback', E'Hello {name}, thank you for using Wekabag (demo). How did it go? Reply with a number from 1 to 5, or tell me what could be better.\n\n{staff}, {branch} branch'),
('collected', false, 'Come back soon', E'Asante {name}! Next time you are in town, your space is waiting at Wekabag (demo) {branch}. Open {hours}.');

-- The server checks that the caller is the owner. One change at a time, so a step always has exactly one in use.
create function public.save_template(p_id int, p_step text, p_name text, p_body text) returns text
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtext('message_templates'));
  if p_id is not null then
    update public.message_templates set name = p_name, body = p_body where id = p_id;
    return case when found then 'ok' else 'gone' end;
  end if;
  if (select count(*) from public.message_templates where step = p_step) >= 8 then return 'full'; end if;
  insert into public.message_templates (step, name, body) values (p_step, p_name, p_body);
  return 'ok';
end $$;

create function public.choose_template(p_id int) returns text
language plpgsql set search_path = '' as $$
declare v_step text;
begin
  perform pg_advisory_xact_lock(hashtext('message_templates'));
  select step into v_step from public.message_templates where id = p_id;
  if v_step is null then return 'gone'; end if;
  update public.message_templates set chosen = false where step = v_step and chosen;
  update public.message_templates set chosen = true where id = p_id;
  return 'ok';
end $$;

create function public.delete_template(p_id int) returns text
language plpgsql set search_path = '' as $$
declare v_step text; v_chosen boolean;
begin
  perform pg_advisory_xact_lock(hashtext('message_templates'));
  select step, chosen into v_step, v_chosen from public.message_templates where id = p_id;
  if v_step is null then return 'gone'; end if;
  if (select count(*) from public.message_templates where step = v_step) = 1 then return 'last'; end if;
  delete from public.message_templates where id = p_id;
  if v_chosen then
    update public.message_templates set chosen = true
     where id = (select min(id) from public.message_templates where step = v_step);
  end if;
  return 'ok';
end $$;

revoke execute on function public.save_template(int, text, text, text), public.choose_template(int), public.delete_template(int)
  from public, anon, authenticated;
grant execute on function public.save_template(int, text, text, text), public.choose_template(int), public.delete_template(int) to service_role;

-- the single thank-you line is replaced by the templates
drop function public.save_note(int, text);
alter table public.locations drop column thanks_note;

commit;
