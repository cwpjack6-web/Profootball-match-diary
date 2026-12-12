-- ============================================================================
-- ProFootball Match Diary V2.2 — Family Sharing (Owner / Editor / Viewer)
-- Run this ONCE in Supabase Dashboard -> SQL Editor -> New Query
-- ============================================================================

-- 1. Family Shares Table
create table if not exists public.family_shares (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  owner_email text not null,
  member_email text not null,
  role text not null check (role in ('viewer', 'editor')) default 'viewer',
  created_at timestamptz not null default now(),
  unique (owner_id, member_email)
);

create index if not exists idx_family_shares_member_email
  on public.family_shares (lower(member_email));

alter table public.family_shares enable row level security;

-- Owner can manage their own invites; invited member can read invites sent to their email
drop policy if exists "Owners manage family_shares" on public.family_shares;
create policy "Owners manage family_shares" on public.family_shares
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "Members read own family_shares" on public.family_shares;
create policy "Members read own family_shares" on public.family_shares
  for select using (lower(member_email) = lower(coalesce(auth.jwt() ->> 'email', '')));

-- 2. Security Definer Helper for Family Access Checks
create or replace function public.has_family_access(target_owner_id uuid, require_write boolean default false)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() = target_owner_id
    or exists (
      select 1
      from public.family_shares fs
      where fs.owner_id = target_owner_id
        and lower(fs.member_email) = lower(coalesce(auth.jwt() ->> 'email', ''))
        and (not require_write or fs.role = 'editor')
    );
$$;

-- 3. Upgrade RLS Policies on Profiles, Matches, Journals, Coach Reports
--    Read: Owner + Viewer + Editor
--    Write (Insert/Update/Delete): Owner + Editor ONLY (Viewer strictly read-only!)

drop policy if exists "Users own profiles" on public.profiles;
drop policy if exists "Family read profiles" on public.profiles;
drop policy if exists "Family write profiles" on public.profiles;
create policy "Family read profiles" on public.profiles
  for select using (public.has_family_access(user_id, false));
create policy "Family write profiles" on public.profiles
  for all using (public.has_family_access(user_id, true))
  with check (public.has_family_access(user_id, true));

drop policy if exists "Users own matches" on public.matches;
drop policy if exists "Family read matches" on public.matches;
drop policy if exists "Family write matches" on public.matches;
create policy "Family read matches" on public.matches
  for select using (public.has_family_access(user_id, false));
create policy "Family write matches" on public.matches
  for all using (public.has_family_access(user_id, true))
  with check (public.has_family_access(user_id, true));

drop policy if exists "Users own journals" on public.journals;
drop policy if exists "Family read journals" on public.journals;
drop policy if exists "Family write journals" on public.journals;
create policy "Family read journals" on public.journals
  for select using (public.has_family_access(user_id, false));
create policy "Family write journals" on public.journals
  for all using (public.has_family_access(user_id, true))
  with check (public.has_family_access(user_id, true));

drop policy if exists "Users own coach_reports" on public.coach_reports;
drop policy if exists "Family read coach_reports" on public.coach_reports;
drop policy if exists "Family write coach_reports" on public.coach_reports;
create policy "Family read coach_reports" on public.coach_reports
  for select using (public.has_family_access(user_id, false));
create policy "Family write coach_reports" on public.coach_reports
  for all using (public.has_family_access(user_id, true))
  with check (public.has_family_access(user_id, true));
