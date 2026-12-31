-- Study Together and invite rewards (TASK-0034, owner request 2026-12-31). Run once in the Supabase SQL editor.
-- Until this has run, the page shows the official links, books and study help, and says that sharing opens shortly.
begin;
-- Study Together (TASK-0034): files, links, jobs and scholarships shared by members; shown after an administrator's check.
create table if not exists public.bookatlas_study_items (
  id uuid primary key,
  user_id text not null check (length(user_id) between 1 and 200),
  display_name text not null check (char_length(display_name) between 1 and 60),
  kind text not null check (kind in ('paper', 'notes', 'scheme', 'progression', 'syllabus', 'vacancy', 'scholarship')),
  country text not null check (country ~ '^[a-z]{2,8}$'),
  level text not null check (level ~ '^[a-z0-9-]{2,20}$'),
  subject text not null check (subject ~ '^[a-z-]{2,30}$'),
  year integer check (year is null or year between 1950 and 2100),
  title text not null check (char_length(title) between 5 and 140),
  description text not null default '' check (char_length(description) <= 2000),
  url text check (url is null or (url ~ '^https://' and char_length(url) <= 500)),
  file_name text check (file_name is null or char_length(file_name) <= 120),
  rights text not null check (rights in ('own', 'permission', 'free')),
  closes_on date,
  status text not null default 'pending' check (status in ('draft', 'pending', 'published', 'rejected', 'hidden')),
  review_note text check (review_note is null or char_length(review_note) <= 500),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists bookatlas_study_items_list_idx on public.bookatlas_study_items (status, kind, country, level, created_at desc);
create index if not exists bookatlas_study_items_user_idx on public.bookatlas_study_items (user_id);

-- Questions (parent_id is null) and their answers.
create table if not exists public.bookatlas_study_posts (
  id uuid primary key,
  parent_id uuid references public.bookatlas_study_posts (id) on delete cascade,
  user_id text not null check (length(user_id) between 1 and 200),
  display_name text not null check (char_length(display_name) between 1 and 60),
  country text not null check (country ~ '^[a-z]{2,8}$'),
  level text not null check (level ~ '^[a-z0-9-]{2,20}$'),
  subject text not null check (subject ~ '^[a-z-]{2,30}$'),
  title text not null default '' check (char_length(title) <= 160),
  body text not null check (char_length(body) between 1 and 4000),
  best_answer uuid,
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists bookatlas_study_posts_list_idx on public.bookatlas_study_posts (status, country, level, created_at desc) where parent_id is null;
create index if not exists bookatlas_study_posts_parent_idx on public.bookatlas_study_posts (parent_id);
create index if not exists bookatlas_study_posts_user_idx on public.bookatlas_study_posts (user_id);

create table if not exists public.bookatlas_study_reports (
  target_id uuid not null,
  kind text not null check (kind in ('item', 'post')),
  reporter_id text not null check (length(reporter_id) between 1 and 200),
  reason text not null check (reason in ('copyright', 'abuse', 'spam', 'wrong')),
  created_at timestamptz not null default now(),
  primary key (target_id, reporter_id)
);

-- When each official site and exam page was last checked, and the papers found there (study/sources.ts).
create table if not exists public.bookatlas_study_checks (
  id text primary key check (char_length(id) between 3 and 200),
  kind text not null check (kind in ('source', 'index', 'paper')),
  ok boolean not null default true,
  fails integer not null default 0,
  http integer,
  checked_at timestamptz,
  changed_at timestamptz,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists bookatlas_study_checks_kind_idx on public.bookatlas_study_checks (kind);
alter table public.bookatlas_study_checks enable row level security;
revoke all on table public.bookatlas_study_checks from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_study_checks to service_role;

-- Study Companion answers per member per day (deleted after a week).
create table if not exists public.bookatlas_study_usage (
  user_id text not null check (length(user_id) between 1 and 200),
  day date not null,
  count integer not null default 0 check (count between 0 and 1000),
  created_at timestamptz not null default now(),
  primary key (user_id, day)
);
alter table public.bookatlas_study_usage enable row level security;
revoke all on table public.bookatlas_study_usage from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_study_usage to service_role;

-- Invite rewards: a reader's code and free Plus days, and who joined with whose code.
create table if not exists public.bookatlas_invites (
  user_id text primary key check (length(user_id) between 1 and 200),
  code text not null unique check (code ~ '^[A-Z2-9]{8}$'),
  days_balance integer not null default 0 check (days_balance between 0 and 3650),
  days_earned integer not null default 0 check (days_earned between 0 and 3650),
  plus_until timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.bookatlas_referrals (
  friend_id text primary key check (length(friend_id) between 1 and 200),
  inviter_id text not null check (length(inviter_id) between 1 and 200),
  friend_name text not null check (char_length(friend_name) between 1 and 60),
  -- A code of the friend's address that cannot be read back: one invite per person, also after deleting an account.
  friend_key text not null unique check (friend_key ~ '^[0-9a-f]{64}$'),
  joined_at timestamptz not null default now(),
  rewarded_at timestamptz,
  check (friend_id <> inviter_id)
);
create index if not exists bookatlas_referrals_inviter_idx on public.bookatlas_referrals (inviter_id);
alter table public.bookatlas_study_items enable row level security;
revoke all on table public.bookatlas_study_items from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_study_items to service_role;
alter table public.bookatlas_study_posts enable row level security;
revoke all on table public.bookatlas_study_posts from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_study_posts to service_role;
alter table public.bookatlas_study_reports enable row level security;
revoke all on table public.bookatlas_study_reports from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_study_reports to service_role;
alter table public.bookatlas_invites enable row level security;
revoke all on table public.bookatlas_invites from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_invites to service_role;
alter table public.bookatlas_referrals enable row level security;
revoke all on table public.bookatlas_referrals from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_referrals to service_role;
commit;
