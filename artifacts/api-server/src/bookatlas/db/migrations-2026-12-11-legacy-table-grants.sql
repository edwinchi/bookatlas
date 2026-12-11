-- Security hardening (2026-12-11): the unprefixed tables left from the earlier setup (books, categories,
-- registered_users, subscribers, campaigns) still gave the public anon and authenticated roles every table
-- permission. The app uses only the bookatlas_* tables through the server, so nothing depends on these grants.
-- Run once in the Supabase SQL editor; safe to run again. Already run by the owner on 2026-12-11.
begin;

do $$
declare t text;
begin
  foreach t in array array['books', 'categories', 'registered_users', 'subscribers', 'campaigns'] loop
    if to_regclass('public.' || t) is not null then
      execute format('revoke all on table public.%I from anon, authenticated', t);
    end if;
  end loop;
end $$;

commit;

-- Check: no table in public should give the public roles anything.
-- select table_name, privilege_type, grantee from information_schema.role_table_grants
--  where table_schema = 'public' and grantee in ('anon', 'authenticated');
