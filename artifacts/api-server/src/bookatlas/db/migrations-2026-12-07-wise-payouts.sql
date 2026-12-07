-- Wise payouts to bank accounts in the United States and Canada (2026-12-07).
-- Run once in the Supabase SQL editor; safe to run again.
begin;

-- The payout method may now be 'wise' (the checks were created with the column, under these default names).
alter table public.bookatlas_author_payouts drop constraint if exists bookatlas_author_payouts_method_check;
alter table public.bookatlas_author_payouts add constraint bookatlas_author_payouts_method_check check (method in ('bank', 'mobile_money', 'wise'));
alter table public.bookatlas_payouts drop constraint if exists bookatlas_payouts_method_check;
alter table public.bookatlas_payouts add constraint bookatlas_payouts_method_check check (method in ('bank', 'mobile_money', 'wise'));

-- The US or Canadian account, its address and Wise's recipient id.
alter table public.bookatlas_author_payouts add column if not exists wise jsonb;
-- The Wise transfer id of a payout.
alter table public.bookatlas_payouts add column if not exists provider_ref text;

commit;
