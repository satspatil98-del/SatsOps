-- SatsOps accounts, feedback and planner sync.
-- Run once in your Supabase project: SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing.
--
-- profiles: one row per person who signed in (name, what they do, day hours).
-- feedback: ratings and comments sent from the app.
-- planners: each account's planner (classes, exams, tasks, habits, goals, XP),
--   so it is the same on every device the person signs in on.
-- push_subscriptions and reminders: the devices that turned reminders on, and
--   the notes to send before exams, events and classes (sent every minute by
--   the send-reminders Edge Function; see docs/reminders-setup.md).
-- Row-Level Security: people can read and change only their own profile and
-- planner, and can send feedback but never read anyone's. You (the project
-- owner) see everything in the Table Editor.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  name text not null check (char_length(name) between 1 and 60),
  avatar_url text,
  occupation_type text not null default 'student'
    check (occupation_type in ('student', 'professional', 'freelancer', 'other')),
  occupation_label text check (char_length(occupation_label) <= 60),
  day_start text not null default '07:00' check (day_start ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  day_end text not null default '23:00' check (day_end ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  timezone text,
  start_mode text check (start_mode in ('fresh', 'sample', 'device')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  message text check (char_length(message) <= 2000),
  page text check (char_length(page) <= 200),
  device text check (device in ('phone', 'tablet', 'desktop')),
  app_version text check (char_length(app_version) <= 40),
  created_at timestamptz not null default now()
);

create index if not exists feedback_created_at_idx on public.feedback (created_at desc);
create index if not exists feedback_user_id_idx on public.feedback (user_id);

alter table public.profiles enable row level security;
alter table public.feedback enable row level security;

-- Only signed-in people reach these tables through the app; anonymous visitors get nothing.
revoke all on public.profiles, public.feedback from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant insert on public.feedback to authenticated;

drop policy if exists "Read own profile" on public.profiles;
create policy "Read own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

drop policy if exists "Create own profile" on public.profiles;
create policy "Create own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "Update own profile" on public.profiles;
create policy "Update own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "Send feedback" on public.feedback;
create policy "Send feedback" on public.feedback
  for insert to authenticated with check ((select auth.uid()) = user_id);

-- ------------------------------------------------------------ planner sync
-- One row per account. `data` is the whole planner as the app stores it;
-- `revision` goes up by one on every save, so two devices saving at the same
-- moment never overwrite each other (the app combines and retries).

create table if not exists public.planners (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) <= 5242880),
  schema_version smallint not null default 1,
  revision bigint not null default 1 check (revision >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.planners enable row level security;

revoke all on public.planners from anon, authenticated;
grant select, insert, update, delete on public.planners to authenticated;

drop policy if exists "Read own planner" on public.planners;
create policy "Read own planner" on public.planners
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Create own planner" on public.planners;
create policy "Create own planner" on public.planners
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own planner" on public.planners;
create policy "Update own planner" on public.planners
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

drop policy if exists "Delete own planner" on public.planners;
create policy "Delete own planner" on public.planners
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Delete my account (Settings → Delete my account; a Google Play requirement)
-- ---------------------------------------------------------------------------
-- Deletes the signed-in person's own login. Their profile, planner and
-- feedback go with it (`on delete cascade` above). It runs with the owner's
-- rights so it can reach auth.users, but only ever for auth.uid(): nobody can
-- delete anyone else, and signed-out visitors can't call it.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to delete your account.';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------------------------------------------------------------------------
-- Reminders (Settings → Reminders): a notification before exams and events
-- ---------------------------------------------------------------------------
-- push_subscriptions: one row per device that turned reminders on. `endpoint`
--   is the address the browser's push service gave that device; `p256dh` and
--   `auth` are its public encryption keys. A device belongs to whoever turned
--   reminders on there last.
-- reminders: what to send and when, worked out by the app from the planner
--   (lib/reminders.js) and replaced whenever the planner changes.
-- The app never reads or writes these tables directly: it calls the functions
-- below, which only ever touch the caller's own rows. The send-reminders Edge
-- Function claims what is due through claim_due_reminders, proving itself with
-- the job key kept in the private schema (which the Data API can't reach).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.reminder_job (
  id smallint primary key default 1 check (id = 1),
  -- Sent by the cron job to the Edge Function, and by the function back here.
  job_key text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  -- The VAPID key pair that signs every push (base64url). The Edge Function
  -- makes it on its first run; the public half is shared with browsers.
  public_key text,
  private_key text
);
insert into private.reminder_job (id) values (1) on conflict (id) do nothing;

create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%' and char_length(endpoint) <= 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

create table if not exists public.reminders (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null check (char_length(key) <= 120),
  send_at timestamptz not null,
  starts_at timestamptz,
  title text not null check (char_length(title) <= 120),
  body text not null check (char_length(body) <= 200),
  url text not null check (char_length(url) <= 200),
  sent_at timestamptz,
  primary key (user_id, key)
);
create index if not exists reminders_due_idx on public.reminders (send_at) where sent_at is null;

alter table public.push_subscriptions enable row level security;
alter table public.reminders enable row level security;
revoke all on public.push_subscriptions, public.reminders from anon, authenticated;

-- The public half of the push key, so a browser can subscribe (null until the
-- Edge Function has run once).
create or replace function public.push_public_key()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public_key from private.reminder_job where id = 1;
$$;

-- Turn reminders on for this device (or move the device to this account).
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then
    raise exception 'Sign in to turn on reminders.';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth)
  values (p_endpoint, v_user, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, updated_at = now();
  -- At most 20 devices per account: the ones used longest ago go.
  delete from public.push_subscriptions
  where user_id = v_user
    and endpoint not in (
      select endpoint from public.push_subscriptions where user_id = v_user order by updated_at desc limit 20
    );
end;
$$;

-- Turn reminders off for this device. Resolves with how many of the account's
-- devices still get them; at none, the account's reminders are cleared.
create or replace function public.forget_push_subscription(p_endpoint text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_devices integer;
begin
  if v_user is null then
    raise exception 'Sign in to turn off reminders.';
  end if;
  delete from public.push_subscriptions where endpoint = p_endpoint and user_id = v_user;
  select count(*) into v_devices from public.push_subscriptions where user_id = v_user;
  if v_devices = 0 then
    delete from public.reminders where user_id = v_user;
  end if;
  return v_devices;
end;
$$;

-- Replace the account's upcoming reminders with `p_items` (from the app:
-- [{ key, sendAt, startsAt, title, body, url }]). Ones already sent stay sent
-- unless their start time moved. Resolves with how many devices get them; with
-- none, nothing is kept.
create or replace function public.set_my_reminders(p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_devices integer;
begin
  if v_user is null then
    raise exception 'Sign in to save reminders.';
  end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) > 300 then
    raise exception 'Send at most 300 reminders as a list.';
  end if;
  select count(*) into v_devices from public.push_subscriptions where user_id = v_user;
  if v_devices = 0 then
    delete from public.reminders where user_id = v_user;
    return 0;
  end if;

  -- Not sent yet and no longer in the planner (a test note stays until sent).
  delete from public.reminders r
  where r.user_id = v_user
    and r.sent_at is null
    and r.key <> 'test'
    and not exists (select 1 from jsonb_array_elements(p_items) item where item ->> 'key' = r.key);

  insert into public.reminders (user_id, key, send_at, starts_at, title, body, url)
  select distinct on (item ->> 'key')
    v_user,
    item ->> 'key',
    (item ->> 'sendAt')::timestamptz,
    (item ->> 'startsAt')::timestamptz,
    item ->> 'title',
    item ->> 'body',
    item ->> 'url'
  from jsonb_array_elements(p_items) item
  where item ->> 'key' ~ '^(event|class):'
  order by item ->> 'key'
  on conflict (user_id, key) do update
    set send_at = excluded.send_at,
        starts_at = excluded.starts_at,
        title = excluded.title,
        body = excluded.body,
        url = excluded.url,
        sent_at = case
          when public.reminders.starts_at is not distinct from excluded.starts_at then public.reminders.sent_at
        end;
  return v_devices;
end;
$$;

-- A test note to every device of the account, sent within a minute.
create or replace function public.send_test_reminder()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_devices integer;
begin
  if v_user is null then
    raise exception 'Sign in to send a test reminder.';
  end if;
  select count(*) into v_devices from public.push_subscriptions where user_id = v_user;
  if v_devices > 0 then
    insert into public.reminders (user_id, key, send_at, title, body, url)
    values (v_user, 'test', now(), 'SatsOps reminders work',
            'This is how a reminder looks before your exams and events.', 'settings')
    on conflict (user_id, key) do update set send_at = now(), sent_at = null;
  end if;
  return v_devices;
end;
$$;

-- For the Edge Function only (it must name the job key). Marks the due
-- reminders as sent and returns them with each person's devices and the push
-- key pair. Nothing is claimed until the key pair exists.
create or replace function public.claim_due_reminders(p_job_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job private.reminder_job;
  v_reminders jsonb;
begin
  select * into v_job from private.reminder_job where id = 1;
  if v_job.job_key is null or p_job_key is distinct from v_job.job_key then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if v_job.public_key is null then
    return jsonb_build_object('publicKey', null, 'privateKey', null, 'reminders', '[]'::jsonb);
  end if;

  -- Tidy up: sent two days ago, started over a day ago, or a test nobody got.
  delete from public.reminders
  where sent_at < now() - interval '2 days'
     or starts_at < now() - interval '1 day'
     or (starts_at is null and send_at < now() - interval '1 hour');

  with due as (
    update public.reminders r
    set sent_at = now()
    from (
      select user_id, key from public.reminders
      where sent_at is null and send_at <= now() and (starts_at is null or starts_at > now())
      order by send_at
      limit 500
      for update skip locked
    ) pick
    where r.user_id = pick.user_id and r.key = pick.key
    returning r.user_id, r.key, r.title, r.body, r.url, r.starts_at
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'key', due.key,
    'title', due.title,
    'body', due.body,
    'url', due.url,
    'startsAt', due.starts_at,
    'devices', (
      select coalesce(jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)), '[]'::jsonb)
      from public.push_subscriptions s
      where s.user_id = due.user_id
    )
  )), '[]'::jsonb)
  into v_reminders
  from due;

  return jsonb_build_object('publicKey', v_job.public_key, 'privateKey', v_job.private_key, 'reminders', v_reminders);
end;
$$;

-- For the Edge Function only: keep the key pair it made on its first run.
create or replace function public.save_push_keys(p_job_key text, p_public_key text, p_private_key text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.reminder_job
  set public_key = p_public_key, private_key = p_private_key
  where id = 1 and job_key = p_job_key and public_key is null;
  if not found and not exists (select 1 from private.reminder_job where id = 1 and job_key = p_job_key) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
end;
$$;

-- For the Edge Function only: forget devices the push service no longer knows
-- (the app was uninstalled or its data cleared).
create or replace function public.forget_push_devices(p_job_key text, p_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_users uuid[];
begin
  if not exists (select 1 from private.reminder_job where id = 1 and job_key = p_job_key) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  with gone as (
    delete from public.push_subscriptions where endpoint = any (p_endpoints) returning user_id
  )
  select array_agg(distinct user_id) into v_users from gone;
  -- A separate statement, so it sees the devices already removed.
  delete from public.reminders r
  where r.user_id = any (v_users)
    and not exists (select 1 from public.push_subscriptions s where s.user_id = r.user_id);
end;
$$;

revoke all on function public.push_public_key() from public, anon;
revoke all on function public.save_push_subscription(text, text, text) from public, anon;
revoke all on function public.forget_push_subscription(text) from public, anon;
revoke all on function public.set_my_reminders(jsonb) from public, anon;
revoke all on function public.send_test_reminder() from public, anon;
grant execute on function public.push_public_key() to authenticated;
grant execute on function public.save_push_subscription(text, text, text) to authenticated;
grant execute on function public.forget_push_subscription(text) to authenticated;
grant execute on function public.set_my_reminders(jsonb) to authenticated;
grant execute on function public.send_test_reminder() to authenticated;

-- The Edge Function calls these with the publishable key; the job key guards them.
revoke all on function public.claim_due_reminders(text) from public;
revoke all on function public.save_push_keys(text, text, text) from public;
revoke all on function public.forget_push_devices(text, text[]) from public;
grant execute on function public.claim_due_reminders(text) to anon;
grant execute on function public.save_push_keys(text, text, text) to anon;
grant execute on function public.forget_push_devices(text, text[]) to anon;

-- Every minute, ask the send-reminders Edge Function to send what is due.
-- If you use another Supabase project, change the address below to yours
-- (Project Settings → API → Project URL, then /functions/v1/send-reminders).
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'satsops-send-reminders',
  '* * * * *',
  $job$
  select net.http_post(
    url := 'https://awdwweulrafzadpaddhp.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'sb_publishable_2w407Scj2dLofCdXBTfSMw_fMx4vmev',
      'x-satsops-job-key', (select job_key from private.reminder_job where id = 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $job$
);

-- Make the Data API see new tables and functions straight away (otherwise the
-- app may say "Not switched on" until Supabase refreshes its list).
notify pgrst, 'reload schema';

-- To read feedback with names (run in the SQL Editor, not from the app):
--   select f.created_at, p.name, p.email, f.rating, f.message, f.page, f.device
--   from public.feedback f join public.profiles p on p.id = f.user_id
--   order by f.created_at desc;
