-- ============================================================================
-- ProFootball Match Diary V2 — Supabase Database & Storage Schema
-- Run this once in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Profiles (Arthur, Karsten, etc.)
create table if not exists public.profiles (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 2. Matches (includes photos[] and proAnalysis telemetry)
create table if not exists public.matches (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  profile_id text not null,
  match_date text,
  opponent text,
  team_id text,
  has_pro_analysis boolean not null default false,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_matches_user_profile on public.matches (user_id, profile_id);
create index if not exists idx_matches_user_date on public.matches (user_id, match_date desc);

-- 3. Journals
create table if not exists public.journals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  profile_id text not null,
  entry_date text,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_journals_user_profile on public.journals (user_id, profile_id);

-- 4. AI Coach Reports
create table if not exists public.coach_reports (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  profile_id text not null,
  month_key text,
  data jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- 5. User Settings (Custom coach avatars, preferences)
create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coach_avatars jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- ── Row Level Security (RLS) ────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.matches enable row level security;
alter table public.journals enable row level security;
alter table public.coach_reports enable row level security;
alter table public.user_settings enable row level security;

drop policy if exists "Users own profiles" on public.profiles;
create policy "Users own profiles" on public.profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users own matches" on public.matches;
create policy "Users own matches" on public.matches
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users own journals" on public.journals;
create policy "Users own journals" on public.journals
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users own coach_reports" on public.coach_reports;
create policy "Users own coach_reports" on public.coach_reports
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "Users own user_settings" on public.user_settings;
create policy "Users own user_settings" on public.user_settings
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ── Storage Bucket for Match Photos & Player Avatars ────────────────────────
insert into storage.buckets (id, name, public)
values ('match-media', 'match-media', true)
on conflict (id) do nothing;

drop policy if exists "Public read match-media" on storage.objects;
create policy "Public read match-media" on storage.objects
  for select using (bucket_id = 'match-media');

drop policy if exists "Users upload own match-media" on storage.objects;
create policy "Users upload own match-media" on storage.objects
  for insert with check (
    bucket_id = 'match-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users update own match-media" on storage.objects;
create policy "Users update own match-media" on storage.objects
  for update using (
    bucket_id = 'match-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );

drop policy if exists "Users delete own match-media" on storage.objects;
create policy "Users delete own match-media" on storage.objects
  for delete using (
    bucket_id = 'match-media'
    and auth.uid()::text = (storage.foldername(name))[1]
  );
