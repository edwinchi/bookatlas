-- BooksAtlas Plus Unlimited (TASK-0033, owner request 2026-12-31). Run once in the Supabase SQL editor.
-- Until this has run, the Plus page says that subscriptions open shortly and nobody can pay.
begin;
-- BooksAtlas Plus Unlimited (TASK-0033): one row per member, a copy of their Stripe subscription (€9.99 every 28 days).
create table if not exists public.bookatlas_memberships (
  user_id text primary key check (length(user_id) between 1 and 200),
  stripe_customer_id text check (stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,100}$'),
  stripe_subscription_id text unique check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]{6,100}$'),
  status text not null default 'none' check (status ~ '^[a-z_]{3,30}$'),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.bookatlas_memberships enable row level security;
revoke all on table public.bookatlas_memberships from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_memberships to service_role;
commit;
