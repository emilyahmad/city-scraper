-- Gives each user's details their own columns, so they can be read and queried in the dashboard and in SQL without
-- digging into the preferences JSON.
--
-- Everything except email is generated from the preferences column the app already pushes (lib/sync.ts), so these
-- stay in step with it automatically and the app needs no changes. Generated columns can't be written to directly.

alter table public.user_data
  add column location text generated always as (nullif(preferences ->> 'location', '')) stored,
  add column address text generated always as (nullif(preferences ->> 'address', '')) stored,
  -- Miles from the address (or the city center)
  add column distance_miles numeric generated always as (
    case when preferences ->> 'distance' ~ '^\d+(\.\d+)?$' then (preferences ->> 'distance')::numeric end
  ) stored,
  -- e.g. "Fri, Sat, Sun"
  add column days text generated always as (nullif(preferences ->> 'days', '')) stored,
  -- e.g. "6:00 PM - 10:00 PM; Sat, Sun: 1:00 PM - 3:00 PM"
  add column times text generated always as (nullif(preferences ->> 'times', '')) stored,
  -- The comma-separated interests as a list, e.g. {Running,Movies,Finance}
  add column interests text[] generated always as (
    coalesce(regexp_split_to_array(nullif(btrim(preferences ->> 'interests'), ''), '\s*,\s*'), '{}')
  ) stored,
  -- Null for users who onboarded before the quiz asked
  add column age integer generated always as (
    case when preferences ->> 'age' ~ '^\d+$' then (preferences ->> 'age')::integer end
  ) stored,
  add column gender text generated always as (nullif(preferences ->> 'gender', '')) stored,
  -- Optional, comma-separated free text, as typed
  add column culture text generated always as (nullif(preferences ->> 'culture', '')) stored,
  add column school text generated always as (nullif(preferences ->> 'school', '')) stored,
  add column university text generated always as (nullif(preferences ->> 'university', '')) stored,
  add column company text generated always as (nullif(preferences ->> 'company', '')) stored,
  -- The sign-in email, copied from auth.users by the trigger below so a user can't set someone else's
  add column email text;

-- Runs as the table owner, since signed-in users can't read auth.users themselves
create function public.set_user_data_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email = (select email from auth.users where id = new.user_id);
  return new;
end;
$$;

revoke execute on function public.set_user_data_email() from public, anon, authenticated;

create trigger user_data_email before insert or update on public.user_data
  for each row execute function public.set_user_data_email();

-- Fill in the email for rows saved before this migration, without touching updated_at (devices compare it with their
-- last sync, and a bump would make each of them reload its row for no reason)
alter table public.user_data disable trigger user_data_updated_at;
update public.user_data d set email = u.email from auth.users u where u.id = d.user_id;
alter table public.user_data enable trigger user_data_updated_at;
