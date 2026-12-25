-- Inner Atlas, phase 2 (TASK-0027): a reader's affirmation progress saved to their account. Run once in the Supabase
-- SQL editor. One row per reader: the deck and repeat count they use, the tier each statement has reached, their daily
-- "how true does this feel" ratings, and their own notes (today's action, evening reflection, wins). The notes are
-- encrypted by the server when PAYOUT_ENCRYPTION_KEY is set. Until this has run, Inner Atlas keeps saving on the device.
begin;
create table if not exists public.bookatlas_inner_atlas (
  user_id text primary key check (length(user_id) between 1 and 200),
  deck text not null default 'calm' check (deck ~ '^[a-z-]{2,30}$'),
  repeat_count integer not null default 7 check (repeat_count between 1 and 108),
  levels jsonb not null default '{}'::jsonb,
  ratings jsonb not null default '[]'::jsonb,
  entries jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.bookatlas_inner_atlas enable row level security;
revoke all on table public.bookatlas_inner_atlas from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_inner_atlas to service_role;
commit;
