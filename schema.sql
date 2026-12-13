-- FocusSpace: Timer & Study Sessions database setup
-- Run this script once in Supabase Dashboard -> SQL Editor -> New query.
-- It creates a private session table for the existing dashboard Supabase Auth users.
-- This module has no separate login screen; it reuses the dashboard session.

create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subject text not null default 'General study'
    check (char_length(trim(subject)) between 1 and 120),
  notes text
    check (notes is null or char_length(notes) <= 500),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_seconds integer not null
    check (duration_seconds > 0 and duration_seconds <= 10800),
  created_at timestamptz not null default now(),
  constraint study_sessions_valid_time check (ended_at >= started_at)
);

create index if not exists study_sessions_user_started_idx
  on public.study_sessions (user_id, started_at desc);

alter table public.study_sessions enable row level security;

-- Re-running this setup replaces these named policies instead of creating duplicates.
drop policy if exists "Users can view their own study sessions" on public.study_sessions;
drop policy if exists "Users can add their own study sessions" on public.study_sessions;
drop policy if exists "Users can delete their own study sessions" on public.study_sessions;

create policy "Users can view their own study sessions"
  on public.study_sessions
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can add their own study sessions"
  on public.study_sessions
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own study sessions"
  on public.study_sessions
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- RLS controls which rows users can access; these grants allow the app to call the table API.
grant usage on schema public to authenticated;
grant select, insert, delete on public.study_sessions to authenticated;
