-- Apply in the Supabase SQL Editor before enabling accounts in config.js.
create table if not exists public.watch_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  media_key text not null check (
    media_key = 'native:big-buck-bunny' or media_key ~ '^youtube:[A-Za-z0-9_-]{11}$'
  ),
  position_seconds integer not null check (position_seconds between 0 and 86400),
  updated_at timestamptz not null default now(),
  primary key (user_id, media_key)
);

alter table public.watch_progress enable row level security;
revoke all on public.watch_progress from anon, public;
grant select, insert, update on public.watch_progress to authenticated;

drop policy if exists "Read own watch progress" on public.watch_progress;
create policy "Read own watch progress" on public.watch_progress
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Insert own watch progress" on public.watch_progress;
create policy "Insert own watch progress" on public.watch_progress
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own watch progress" on public.watch_progress;
create policy "Update own watch progress" on public.watch_progress
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
