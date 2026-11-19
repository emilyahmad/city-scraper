-- Each user's saved data, one row per Supabase auth user (anonymous for now, upgradable to email or Apple sign-in later
-- without changing their id). The app keeps working from its local copy and mirrors it here (lib/sync.ts), so the
-- columns hold the stores' own shapes as JSON.
create table public.user_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The first name typed at sign-in (store/auth.ts) and the display name shown and edited in settings (store/profile.ts)
  first_name text not null,
  display_name text not null,
  -- True once the preferences quiz is done
  onboarded boolean not null default false,
  -- PreferenceValues (types/preferences.ts): plain strings, e.g. {"days": "Fri, Sat, Sun", ...}
  preferences jsonb not null default '{}'::jsonb,
  -- Whole EventItems, since the scraped feed changes and a pinned event may drop out of it
  pinned_events jsonb not null default '[]'::jsonb,
  -- Every archived event id (kept out of the feed), and the latest 100 archived events whole (for the Archived section)
  archived_ids jsonb not null default '[]'::jsonb,
  archived_events jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_data enable row level security;

-- Users only ever see and change their own row. Anonymous users are signed in (role "authenticated"), so this covers them.
create policy "Users read their own data" on public.user_data
  for select to authenticated using ((select auth.uid()) = user_id);

create policy "Users add their own data" on public.user_data
  for insert to authenticated with check ((select auth.uid()) = user_id);

create policy "Users update their own data" on public.user_data
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Users delete their own data" on public.user_data
  for delete to authenticated using ((select auth.uid()) = user_id);

create function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger user_data_updated_at before update on public.user_data
  for each row execute function public.touch_updated_at();
