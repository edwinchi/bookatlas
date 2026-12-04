-- Mobile money through pawaPay (M-Pesa, MTN MoMo, Orange Money, Airtel Money …). Run once in the Supabase SQL editor before deploying.
begin;
create table if not exists public.bookatlas_mobile_money_orders (
  id uuid primary key,
  user_id text not null,
  email text,
  name text,
  book_ids text[] not null,
  lines jsonb not null,
  amount_cents integer not null,
  waiver_at timestamptz not null,
  country text not null,
  currency text not null,
  local_amount text not null,
  status text not null default 'new' check (status in ('new','pending','paid','failed','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_mobile_money_orders_user_idx on public.bookatlas_mobile_money_orders (user_id, created_at desc);
alter table public.bookatlas_mobile_money_orders enable row level security;
revoke all on table public.bookatlas_mobile_money_orders from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_mobile_money_orders to service_role;
commit;
