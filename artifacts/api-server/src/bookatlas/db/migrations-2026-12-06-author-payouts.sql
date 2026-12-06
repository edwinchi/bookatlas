-- Author payouts (step 12, 2026-12-06). Run once in the Supabase SQL editor; safe to run again.
begin;

-- Author payouts (step 12, 2026-12-06): mobile money wallets as a payout method, and the payout ledger.
alter table public.bookatlas_author_payouts add column if not exists method text not null default 'bank' check (method in ('bank', 'mobile_money'));
-- Mobile money rows keep iban as '' (the column stays not null).
alter table public.bookatlas_author_payouts add column if not exists mm_country text check (mm_country ~ '^[A-Z]{2}$');
alter table public.bookatlas_author_payouts add column if not exists mm_phone text check (mm_phone ~ '^[0-9]{9,15}$');
alter table public.bookatlas_author_payouts add column if not exists mm_provider text;
create table if not exists public.bookatlas_payouts (
  id uuid primary key,
  user_id text not null,
  amount_cents integer not null check (amount_cents > 0),
  method text not null check (method in ('bank', 'mobile_money')),
  destination text not null,
  account_holder text not null,
  iban text,
  bic text,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  local_amount text,
  status text not null check (status in ('pending', 'sent', 'paid', 'failed')),
  batch_id text,
  failure text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_payouts_user_idx on public.bookatlas_payouts (user_id, created_at desc);
create index if not exists bookatlas_payouts_status_idx on public.bookatlas_payouts (status, batch_id);

alter table public.bookatlas_payouts enable row level security;
revoke all on table public.bookatlas_payouts from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_payouts to service_role;

commit;
