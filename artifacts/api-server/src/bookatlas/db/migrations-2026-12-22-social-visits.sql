-- Visits from authors' social media posts (TASK-0021). Run once in the Supabase SQL editor.
-- Counts only: per book, per app and per day. Nothing about the visitor is stored (no IP, no account, no cookie).
-- Until this has run, the site works as before and the social media kit says visit counts are not on yet.
begin;
create table if not exists public.bookatlas_social_visits (
  book_id text not null check (book_id ~ '^[A-Za-z0-9_.-]{1,120}$'),
  channel text not null check (channel in ('facebook', 'instagram', 'x', 'linkedin', 'tiktok', 'whatsapp', 'link', 'readers')),
  day date not null,
  visits integer not null default 0 check (visits >= 0),
  primary key (book_id, channel, day)
);
create index if not exists bookatlas_social_visits_day_idx on public.bookatlas_social_visits (day);
alter table public.bookatlas_social_visits enable row level security;
revoke all on table public.bookatlas_social_visits from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_social_visits to service_role;

-- One visit more, in one statement, so visits arriving together are all counted.
create or replace function public.bookatlas_count_social_visit(p_book text, p_channel text)
returns void language sql security definer set search_path = public as $$
  insert into public.bookatlas_social_visits (book_id, channel, day, visits)
  values (p_book, p_channel, (now() at time zone 'utc')::date, 1)
  on conflict (book_id, channel, day) do update set visits = public.bookatlas_social_visits.visits + 1;
$$;
revoke all on function public.bookatlas_count_social_visit(text, text) from public, anon, authenticated;
grant execute on function public.bookatlas_count_social_visit(text, text) to service_role;
commit;
