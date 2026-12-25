-- Inner Atlas Plus (TASK-0028, owner decision 2026-12-25): a 13-day free trial for every signed-in reader, then
-- €4.99 a month through Stripe; the administrator always has full access. Run once in the Supabase SQL editor.
-- One row per reader: when their trial began and, once they subscribe, their Stripe subscription and its state.
-- Until this has run, nobody is locked out of Inner Atlas.
begin;
create table if not exists public.bookatlas_inner_atlas_plus (
  user_id text primary key check (length(user_id) between 1 and 200),
  trial_started_at timestamptz not null default now(),
  stripe_customer_id text check (stripe_customer_id is null or stripe_customer_id ~ '^cus_[A-Za-z0-9]{6,100}$'),
  stripe_subscription_id text unique check (stripe_subscription_id is null or stripe_subscription_id ~ '^sub_[A-Za-z0-9]{6,100}$'),
  status text not null default 'none' check (status ~ '^[a-z_]{3,30}$'),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.bookatlas_inner_atlas_plus enable row level security;
revoke all on table public.bookatlas_inner_atlas_plus from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_inner_atlas_plus to service_role;
commit;
