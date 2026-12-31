-- Bookatlas Supabase schema.
-- Review and run in the intended Supabase project's SQL Editor, or through a
-- separately authorized PostgreSQL administrator connection. The REST service
-- key alone cannot create these tables. This script does not insert demo data
-- or delete records. Keep service-role credentials on the server only.
-- Every table and index below is Bookatlas-prefixed. Existing unprefixed
-- tables (including public.categories) are deliberately left untouched.
begin;

-- An incompatible already-prefixed table also requires explicit review.
do $$
begin
  if to_regclass('public.bookatlas_categories') is not null and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bookatlas_categories' and column_name = 'name'
  ) then
    raise exception 'Setup stopped: existing bookatlas_categories has an incompatible schema. Review it before proceeding.';
  end if;
end $$;

create table if not exists public.bookatlas_books (
  id text primary key,
  title text not null,
  author text not null,
  primary_genre text,
  price numeric,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_books_primary_genre_idx on public.bookatlas_books (primary_genre);

-- Catalogue at scale (TASK-0005): indexed columns, full-text search and precomputed category
-- counts so 1.5M+ titles answer in milliseconds. `data` keeps the whole record, `card` the list view.
alter table public.bookatlas_books
  add column if not exists card jsonb,
  add column if not exists subtitle text,
  add column if not exists genres text[] not null default '{}',
  add column if not exists format text,
  add column if not exists language text,
  add column if not exists original_price numeric,
  add column if not exists rating numeric not null default 0,
  add column if not exists review_count integer not null default 0,
  add column if not exists is_deal boolean not null default false,
  add column if not exists is_bestseller boolean not null default false,
  add column if not exists is_new_release boolean not null default false,
  add column if not exists is_editor_pick boolean not null default false,
  add column if not exists is_plus boolean not null default false,
  add column if not exists is_sample boolean not null default false,
  add column if not exists has_audio boolean not null default false,
  add column if not exists has_reader_content boolean not null default false,
  add column if not exists published_at date,
  add column if not exists popularity real not null default 0,
  add column if not exists search_text text not null default '',
  add column if not exists search tsvector generated always as (to_tsvector('simple', search_text)) stored;
create index if not exists bookatlas_books_search_idx on public.bookatlas_books using gin (search);
create index if not exists bookatlas_books_genres_idx on public.bookatlas_books using gin (genres);
-- One index per sort, carrying the categories: a category page is an index-only scan.
create index if not exists bookatlas_books_featured_idx on public.bookatlas_books (is_editor_pick desc, popularity desc, id) include (genres);
create index if not exists bookatlas_books_bestseller_idx on public.bookatlas_books (is_bestseller desc, popularity desc, id) include (genres);
create index if not exists bookatlas_books_rating_idx on public.bookatlas_books (rating desc, popularity desc, id) include (genres);
create index if not exists bookatlas_books_price_idx on public.bookatlas_books (price, popularity desc, id) include (genres);
create index if not exists bookatlas_books_newest_idx on public.bookatlas_books (published_at desc nulls last, popularity desc, id) include (genres);
create index if not exists bookatlas_books_format_idx on public.bookatlas_books (format, popularity desc);
create index if not exists bookatlas_books_language_idx on public.bookatlas_books (language, popularity desc);
create index if not exists bookatlas_books_plus_idx on public.bookatlas_books (popularity desc) where is_plus;
create index if not exists bookatlas_books_audio_idx on public.bookatlas_books (popularity desc) where has_audio;

-- Category, language and format counts, refreshed after catalogue writes (at most once a minute).
create materialized view if not exists public.bookatlas_catalog_facets as
  select 'category'::text as kind, g as name, count(*)::bigint as n from public.bookatlas_books, unnest(genres) as g group by g
  union all select 'language', language, count(*) from public.bookatlas_books where language is not null group by language
  union all select 'format', format, count(*) from public.bookatlas_books where format is not null group by format
  union all select 'total', 'all', count(*) from public.bookatlas_books;
create unique index if not exists bookatlas_catalog_facets_key on public.bookatlas_catalog_facets (kind, name);
create or replace function public.bookatlas_catalog_facets() returns table (kind text, name text, n bigint)
  language sql stable security definer set search_path = public
  as $$ select kind, name, n from public.bookatlas_catalog_facets $$;
create or replace function public.bookatlas_refresh_catalog_facets() returns void
  language sql security definer set search_path = public
  as $$ refresh materialized view concurrently public.bookatlas_catalog_facets $$;
revoke all on public.bookatlas_catalog_facets from anon, authenticated;
revoke all on function public.bookatlas_catalog_facets() from public, anon, authenticated;
revoke all on function public.bookatlas_refresh_catalog_facets() from public, anon, authenticated;
grant select on public.bookatlas_catalog_facets to service_role;
grant execute on function public.bookatlas_catalog_facets() to service_role;
grant execute on function public.bookatlas_refresh_catalog_facets() to service_role;

create table if not exists public.bookatlas_categories (
  name text primary key,
  created_at timestamptz not null default now()
);

create table if not exists public.bookatlas_registered_users (
  email text primary key,
  name text,
  registered_at bigint not null,
  last_active bigint not null,
  reading_streak integer not null default 0,
  books_read integer not null default 0
);

create table if not exists public.bookatlas_subscribers (
  email text primary key,
  name text,
  tier text,
  status text not null default 'subscribed',
  subscribed_at bigint not null,
  unsubscribed_at bigint,
  tags jsonb not null default '[]',
  source text,
  unsubscribe_token text not null,
  emails_received_count integer not null default 0,
  last_email_sent_at bigint,
  last_opened_at bigint,
  last_clicked_at bigint,
  bounce_reason text,
  reading_interests jsonb,
  user_discount_code text,
  reading_streak_days integer,
  pages_read_total integer
);
create index if not exists bookatlas_subscribers_status_idx on public.bookatlas_subscribers (status);

create table if not exists public.bookatlas_campaigns (
  id text primary key,
  sent_at bigint not null,
  data jsonb not null,
  created_at timestamptz not null default now()
);

-- Existing/seeded contacts are NOT assumed to have consented to marketing.
alter table public.bookatlas_subscribers add column if not exists marketing_consent_at timestamptz;
alter table public.bookatlas_subscribers add column if not exists marketing_consent_source text;
alter table public.bookatlas_subscribers add column if not exists is_demo boolean not null default true;
alter table public.bookatlas_subscribers add column if not exists suppressed boolean not null default false;

-- Job payloads contain metadata and private object paths, never uploaded files,
-- full manuscript text, EPUB bytes, or audio encoded as base64.
create table if not exists public.bookatlas_publishing_jobs (
  id uuid primary key,
  owner_id text not null,
  status text not null default 'queued'
    check (status in ('queued','running','review','published','failed','cancelled')),
  stage text not null default 'upload',
  version integer not null default 0,
  lease_token uuid,
  lease_until timestamptz,
  is_test boolean not null default true,
  data jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_publishing_jobs_queue_idx
  on public.bookatlas_publishing_jobs (status, lease_until, created_at);

create table if not exists public.bookatlas_publishing_messages (
  id text primary key,
  job_id uuid not null references public.bookatlas_publishing_jobs(id),
  recipient text not null,
  kind text not null check (kind in ('publisher','reader','test')),
  status text not null default 'queued'
    check (status in ('queued','sending','accepted','delivered','failed','suppressed','unknown')),
  provider_id text,
  attempts integer not null default 0,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (job_id, recipient, kind)
);

-- Controlled fixtures are isolated from the public books table.
create table if not exists public.bookatlas_publishing_test_books (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- eBook submissions (TASK-0003). Files live in the private Storage bucket `bookatlas-ebooks`;
-- rows hold intake answers, the preparation report and object keys, never file bytes.
create table if not exists public.bookatlas_ebook_submissions (
  id uuid primary key,
  owner_id text not null,
  status text not null default 'uploading'
    check (status in ('uploading','preparing','checking','ready','needs_author','published','rejected')),
  data jsonb not null default '{}',
  book_id text,
  lease_until timestamptz,
  purge_after timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_ebook_submissions_owner_idx on public.bookatlas_ebook_submissions (owner_id, created_at desc);
create index if not exists bookatlas_ebook_submissions_queue_idx on public.bookatlas_ebook_submissions (status, lease_until);

-- Store rejection messages, matched to preparation rules so future books are checked for them.
create table if not exists public.bookatlas_prep_feedback (
  id uuid primary key,
  submission_id uuid references public.bookatlas_ebook_submissions(id),
  store text not null,
  message text not null,
  matched_rules text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- eBook purchases (TASK-0004): one row per book per Stripe Checkout session. Kept as the
-- order record (Dutch fiscal retention: 7 years); a full refund sets status 'refunded'.
create table if not exists public.bookatlas_purchases (
  id uuid primary key,
  user_id text not null,
  book_id text not null,
  checkout_session_id text not null,
  payment_intent_id text,
  amount_total integer not null,
  currency text not null,
  status text not null default 'paid' check (status in ('paid','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (checkout_session_id, book_id)
);
create index if not exists bookatlas_purchases_user_idx on public.bookatlas_purchases (user_id, status);
create index if not exists bookatlas_purchases_intent_idx on public.bookatlas_purchases (payment_intent_id);

-- Invoices (owner decision 2026-11-14: BookAtlas, not Stripe, handles VAT). One per paid Checkout
-- session, numbered sequentially by `seq`; kept 7 years (Dutch fiscal retention). Erasure removes the
-- buyer's name and email and replaces user_id with a marker.
create table if not exists public.bookatlas_invoices (
  seq bigint generated always as identity primary key,
  checkout_session_id text not null unique,
  payment_intent_id text,
  user_id text not null,
  buyer_email text,
  buyer_name text,
  buyer_country text check (buyer_country ~ '^[A-Z]{2}$'),
  vat_scheme text not null check (vat_scheme in ('nl-domestic','nl-eu-threshold','outside-eu','unknown-country-nl','nl-service')),
  vat_rate_bp integer not null check (vat_rate_bp between 0 and 10000),
  currency text not null,
  amount_gross integer not null,
  amount_net integer not null,
  amount_vat integer not null,
  lines jsonb not null,
  status text not null default 'issued' check (status in ('issued','refunded')),
  issued_at timestamptz not null default now(),
  refunded_at timestamptz,
  -- When the buyer expressly asked for immediate access and acknowledged losing the 14-day right of
  -- withdrawal (Directive 2011/83/EU art. 16(m)); null means the withdrawal right still applies.
  withdrawal_waiver_at timestamptz,
  -- Buyer refund requests (14 days after purchase), decided by an administrator.
  refund_requested_at timestamptz,
  refund_reason text check (char_length(refund_reason) <= 1000),
  refund_decision text check (refund_decision in ('approved','declined')),
  refund_decided_at timestamptz,
  refund_decided_by text,
  check (amount_gross = amount_net + amount_vat)
);
create index if not exists bookatlas_invoices_user_idx on public.bookatlas_invoices (user_id, seq desc);
create index if not exists bookatlas_invoices_intent_idx on public.bookatlas_invoices (payment_intent_id);
create index if not exists bookatlas_invoices_issued_idx on public.bookatlas_invoices (issued_at);

-- Crypto payments (CoinGate, paid out in EUR): orders waiting for or holding a crypto payment.
create table if not exists public.bookatlas_crypto_orders (
  id uuid primary key,
  user_id text not null,
  email text,
  name text,
  book_ids text[] not null,
  lines jsonb not null,
  amount_cents integer not null,
  waiver_at timestamptz not null,
  callback_token text not null,
  coingate_id bigint unique,
  status text not null default 'new' check (status in ('new','pending','confirming','paid','invalid','expired','canceled','refunded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_crypto_orders_user_idx on public.bookatlas_crypto_orders (user_id, created_at desc);

-- Mobile money (pawaPay): orders paid from an African mobile wallet in the local currency; invoiced in euros.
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

-- Reader: the last place read in each book, per account (synced across devices).
create table if not exists public.bookatlas_reader_progress (
  user_id text not null,
  book_id text not null,
  chapter_index integer not null check (chapter_index >= 0),
  paragraph_index integer not null check (paragraph_index >= 0),
  progress_percent integer not null check (progress_percent between 0 and 100),
  device text,
  updated_at timestamptz not null default now(),
  primary key (user_id, book_id)
);

-- Reader: highlights, bookmarks and notes.
create table if not exists public.bookatlas_reader_annotations (
  id uuid primary key,
  user_id text not null,
  book_id text not null,
  kind text not null check (kind in ('highlight', 'bookmark', 'note')),
  color text check (color in ('yellow', 'green', 'blue', 'pink', 'purple', 'orange')),
  chapter_index integer not null check (chapter_index >= 0),
  paragraph_index integer not null check (paragraph_index >= 0),
  excerpt text not null default '',
  note text,
  shared boolean not null default false,
  display_name text,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_reader_annotations_book_chapter_idx on public.bookatlas_reader_annotations (book_id, chapter_index, kind);
create index if not exists bookatlas_reader_annotations_user_book_idx on public.bookatlas_reader_annotations (user_id, book_id, created_at desc);

-- Reader: display and read-aloud settings.
create table if not exists public.bookatlas_reader_preferences (
  user_id text primary key,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Reader: reading sessions, for reading time, speed and streaks.
create table if not exists public.bookatlas_reading_sessions (
  id uuid primary key,
  user_id text not null,
  book_id text not null,
  started_at timestamptz not null,
  seconds integer not null check (seconds between 0 and 21600),
  paragraphs integer not null default 0,
  words integer not null default 0,
  device text
);
create index if not exists bookatlas_reading_sessions_user_idx on public.bookatlas_reading_sessions (user_id, started_at desc);

-- Author payouts (cycle 6): SEPA IBAN and tax details (DAC7)
create table if not exists public.bookatlas_author_payouts (
  user_id text primary key,
  account_holder text not null,
  iban text not null,
  bic text,
  address text not null,
  country text not null check (country ~ '^[A-Z]{2}$'),
  tax_id text,
  vat_id text,
  business boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Author payouts (step 12, 2026-12-06): mobile money wallets as a payout method, and the payout ledger.
alter table public.bookatlas_author_payouts add column if not exists method text not null default 'bank' check (method in ('bank', 'mobile_money', 'wise'));
-- Mobile money rows keep iban as '' (the column stays not null).
alter table public.bookatlas_author_payouts add column if not exists mm_country text check (mm_country ~ '^[A-Z]{2}$');
alter table public.bookatlas_author_payouts add column if not exists mm_phone text check (mm_phone ~ '^[0-9]{9,15}$');
alter table public.bookatlas_author_payouts add column if not exists mm_provider text;
-- Wise payouts (US and Canadian bank accounts, 2026-12-07): the account, address and Wise recipient id.
alter table public.bookatlas_author_payouts add column if not exists wise jsonb;
create table if not exists public.bookatlas_payouts (
  id uuid primary key,
  user_id text not null,
  amount_cents integer not null check (amount_cents > 0),
  method text not null check (method in ('bank', 'mobile_money', 'wise')),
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
-- Wise payouts: the Wise transfer id.
alter table public.bookatlas_payouts add column if not exists provider_ref text;
create index if not exists bookatlas_payouts_user_idx on public.bookatlas_payouts (user_id, created_at desc);
create index if not exists bookatlas_payouts_status_idx on public.bookatlas_payouts (status, batch_id);

-- Follow authors (cycle 5c): explicit consent to e-mails about an author's new books.
create table if not exists public.bookatlas_follows (
  user_id text not null,
  author_slug text not null check (author_slug ~ '^[a-z0-9-]{2,80}$'),
  author_name text not null,
  email text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, author_slug)
);
create index if not exists bookatlas_follows_author_idx on public.bookatlas_follows (author_slug);

-- Reader reviews and ratings (TASK-0009): one per reader per book.
create table if not exists public.bookatlas_reviews (
  id uuid primary key,
  book_id text not null,
  user_id text not null,
  display_name text not null check (char_length(display_name) between 1 and 80),
  rating smallint not null check (rating between 1 and 5),
  title text check (char_length(title) <= 120),
  body text not null check (char_length(body) between 20 and 2000),
  verified_purchase boolean not null default false,
  status text not null default 'published' check (status in ('published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (book_id, user_id)
);
create index if not exists bookatlas_reviews_book_idx on public.bookatlas_reviews (book_id, status, created_at desc);
create index if not exists bookatlas_reviews_user_idx on public.bookatlas_reviews (user_id);

-- Natural audiobook narration (TASK-0008): one row per order; segments hold the plan and progress.
create table if not exists public.bookatlas_narrations (
  id uuid primary key,
  book_id text not null,
  owner_id text not null,
  title text not null,
  voice text not null check (voice in ('Sulafat','Charon')),
  status text not null check (status in ('awaiting_payment','paid','approved','running','done','failed','declined','refunded')),
  price_cents integer not null,
  words integer not null,
  estimate_micros bigint not null,
  spent_micros bigint not null default 0,
  segments jsonb not null,
  done integer not null default 0,
  total integer not null,
  seconds numeric not null default 0,
  checkout_session_id text unique,
  payment_intent_id text,
  lease_token text,
  lease_until timestamptz,
  error text,
  decided_by text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists bookatlas_narrations_book_idx on public.bookatlas_narrations (book_id, created_at desc);
create index if not exists bookatlas_narrations_owner_idx on public.bookatlas_narrations (owner_id, created_at desc);
create index if not exists bookatlas_narrations_status_idx on public.bookatlas_narrations (status);
create index if not exists bookatlas_invoices_refund_idx on public.bookatlas_invoices (refund_requested_at) where refund_requested_at is not null;

-- Only the backend service role may access application tables directly.
-- Public catalog requests still go through Bookatlas's explicit public API.
alter table public.bookatlas_books enable row level security;
alter table public.bookatlas_categories enable row level security;
alter table public.bookatlas_registered_users enable row level security;
alter table public.bookatlas_subscribers enable row level security;
alter table public.bookatlas_campaigns enable row level security;
alter table public.bookatlas_publishing_jobs enable row level security;
alter table public.bookatlas_publishing_messages enable row level security;
alter table public.bookatlas_publishing_test_books enable row level security;
alter table public.bookatlas_ebook_submissions enable row level security;
alter table public.bookatlas_prep_feedback enable row level security;
alter table public.bookatlas_purchases enable row level security;
alter table public.bookatlas_invoices enable row level security;
alter table public.bookatlas_narrations enable row level security;
alter table public.bookatlas_reviews enable row level security;
alter table public.bookatlas_follows enable row level security;
alter table public.bookatlas_crypto_orders enable row level security;
alter table public.bookatlas_mobile_money_orders enable row level security;
alter table public.bookatlas_author_payouts enable row level security;
alter table public.bookatlas_payouts enable row level security;
alter table public.bookatlas_reader_progress enable row level security;
alter table public.bookatlas_reader_annotations enable row level security;
alter table public.bookatlas_reader_preferences enable row level security;
-- Reading groups: a private group around one book, joined with an invite code.
create table if not exists public.bookatlas_reading_groups (
  id uuid primary key,
  book_id text not null,
  name text not null check (char_length(name) between 2 and 80),
  owner_id text not null,
  invite_code text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists bookatlas_reading_groups_owner_idx on public.bookatlas_reading_groups (owner_id);

create table if not exists public.bookatlas_reading_group_members (
  group_id uuid not null references public.bookatlas_reading_groups (id) on delete cascade,
  user_id text not null,
  display_name text not null,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists bookatlas_reading_group_members_user_idx on public.bookatlas_reading_group_members (user_id);

-- Group discussion, optionally about one chapter (shown behind a spoiler guard to readers not there yet).
create table if not exists public.bookatlas_reading_group_posts (
  id uuid primary key,
  group_id uuid not null references public.bookatlas_reading_groups (id) on delete cascade,
  user_id text not null,
  display_name text not null,
  chapter_index integer check (chapter_index >= 0),
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'published' check (status in ('published', 'hidden')),
  created_at timestamptz not null default now()
);
create index if not exists bookatlas_reading_group_posts_group_idx on public.bookatlas_reading_group_posts (group_id, created_at desc);

-- Reports of shared notes and group posts; three reports hide the item until an administrator decides.
create table if not exists public.bookatlas_reader_reports (
  id uuid primary key,
  kind text not null check (kind in ('annotation', 'post')),
  target_id uuid not null,
  reporter_id text not null,
  reason text,
  created_at timestamptz not null default now(),
  unique (kind, target_id, reporter_id)
);

-- Schools and teams (Reading Intelligence phase 3): a class with an invite code, a reading list and its members.
create table if not exists public.bookatlas_reading_classes (
  id uuid primary key,
  owner_id text not null,
  name text not null check (char_length(name) between 2 and 80),
  kind text not null default 'class' check (kind in ('class', 'team')),
  invite_code text not null unique,
  books jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists bookatlas_reading_classes_owner_idx on public.bookatlas_reading_classes (owner_id);

create table if not exists public.bookatlas_reading_class_members (
  class_id uuid not null references public.bookatlas_reading_classes (id) on delete cascade,
  user_id text not null,
  display_name text not null,
  role text not null check (role in ('teacher', 'member')),
  joined_at timestamptz not null default now(),
  primary key (class_id, user_id)
);
create index if not exists bookatlas_reading_class_members_user_idx on public.bookatlas_reading_class_members (user_id);
-- Phase 4 (2026-11-25): due dates on the reading list, class quizzes and each member's quiz scores.
alter table public.bookatlas_reading_classes add column if not exists due_dates jsonb not null default '{}'::jsonb, add column if not exists quizzes jsonb not null default '[]'::jsonb;
alter table public.bookatlas_reading_class_members add column if not exists quiz_scores jsonb not null default '{}'::jsonb;

alter table public.bookatlas_reading_sessions enable row level security;
alter table public.bookatlas_reading_groups enable row level security;
alter table public.bookatlas_reading_group_members enable row level security;
alter table public.bookatlas_reading_group_posts enable row level security;
alter table public.bookatlas_reader_reports enable row level security;
alter table public.bookatlas_reading_classes enable row level security;
alter table public.bookatlas_reading_class_members enable row level security;
revoke all on table public.bookatlas_books, public.bookatlas_categories,
  public.bookatlas_registered_users, public.bookatlas_subscribers, public.bookatlas_campaigns,
  public.bookatlas_publishing_jobs, public.bookatlas_publishing_messages,
  public.bookatlas_publishing_test_books, public.bookatlas_ebook_submissions,
  public.bookatlas_prep_feedback, public.bookatlas_purchases, public.bookatlas_invoices, public.bookatlas_narrations, public.bookatlas_reviews, public.bookatlas_follows, public.bookatlas_crypto_orders, public.bookatlas_mobile_money_orders, public.bookatlas_author_payouts, public.bookatlas_payouts, public.bookatlas_reader_progress, public.bookatlas_reader_annotations, public.bookatlas_reader_preferences, public.bookatlas_reading_sessions, public.bookatlas_reading_groups, public.bookatlas_reading_group_members, public.bookatlas_reading_group_posts, public.bookatlas_reader_reports, public.bookatlas_reading_classes, public.bookatlas_reading_class_members from anon, authenticated;
grant select, insert, update, delete on table public.bookatlas_books, public.bookatlas_categories,
  public.bookatlas_registered_users, public.bookatlas_subscribers, public.bookatlas_campaigns,
  public.bookatlas_publishing_jobs, public.bookatlas_publishing_messages,
  public.bookatlas_publishing_test_books, public.bookatlas_ebook_submissions,
  public.bookatlas_prep_feedback, public.bookatlas_purchases, public.bookatlas_invoices, public.bookatlas_narrations, public.bookatlas_reviews, public.bookatlas_follows, public.bookatlas_crypto_orders, public.bookatlas_mobile_money_orders, public.bookatlas_author_payouts, public.bookatlas_payouts, public.bookatlas_reader_progress, public.bookatlas_reader_annotations, public.bookatlas_reader_preferences, public.bookatlas_reading_sessions, public.bookatlas_reading_groups, public.bookatlas_reading_group_members, public.bookatlas_reading_group_posts, public.bookatlas_reader_reports, public.bookatlas_reading_classes, public.bookatlas_reading_class_members to service_role;
-- Visits from authors' social media posts (TASK-0021): counts only, per book, app and day.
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
-- Inner Atlas (TASK-0027): a reader's affirmation progress; notes sealed when PAYOUT_ENCRYPTION_KEY is set.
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
-- Inner Atlas Plus (TASK-0028): the reader's 13-day trial and their €4.99 monthly Stripe subscription.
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
  -- When the free month for sharing files and inviting friends was given.
  month_at timestamptz,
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
