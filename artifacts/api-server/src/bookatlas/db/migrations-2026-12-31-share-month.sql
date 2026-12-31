-- Study Together (TASK-0034): the free month for sharing 6 files and inviting 3 friends, given once per person.
-- Safe to run more than once. Run it before the version that uses it goes live.
alter table public.bookatlas_invites add column if not exists month_at timestamptz;
notify pgrst, 'reload schema';
