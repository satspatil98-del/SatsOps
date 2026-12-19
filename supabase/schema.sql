-- SatsOps accounts, feedback and planner sync.
-- Run once in your Supabase project: SQL Editor → New query → paste → Run.
-- Safe to run again: it only creates what is missing.
--
-- profiles: one row per person who signed in (name, what they do, day hours).
-- feedback: ratings and comments sent from the app.
-- planners: each account's planner (classes, exams, tasks, habits, goals, XP),
--   so it is the same on every device the person signs in on.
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

-- Make the Data API see new tables and functions straight away (otherwise the
-- app may say "Not switched on" until Supabase refreshes its list).
notify pgrst, 'reload schema';

-- To read feedback with names (run in the SQL Editor, not from the app):
--   select f.created_at, p.name, p.email, f.rating, f.message, f.page, f.device
--   from public.feedback f join public.profiles p on p.id = f.user_id
--   order by f.created_at desc;
