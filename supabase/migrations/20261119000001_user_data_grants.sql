-- Newer Supabase projects don't expose tables made in SQL to the API roles automatically, so signed-in users need
-- access granted. Row level security (the first migration's policies) still limits each of them to their own row.
-- Signed-out visitors (anon) get nothing.
grant select, insert, update, delete on table public.user_data to authenticated;
