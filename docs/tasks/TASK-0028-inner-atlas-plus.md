# TASK-0028: Inner Atlas Plus (13-day trial, then €4.99 a month)

Owner decision 2026-12-25: only the administrator has full access to everything; every other reader gets a 13-day free
trial of Inner Atlas, after which they need the monthly subscription to keep using it. Approval level 2 (payments,
schema, permissions). Replaces the one-off €4.99 card design set, which was never released.

## What it does

- Inner Atlas needs a signed-in account, so the trial counts once per reader. The trial starts the first time a reader
  opens Inner Atlas (`bookatlas_inner_atlas_plus.trial_started_at`, insert-only).
- Day 1 to 13: full access, with "Free trial: n days left" and a subscribe button. After that: a paywall screen; the
  server answers 402 to saving and loading. Everything the reader saved is kept and returns when they subscribe.
- The administrator (`role = admin`) always has full access.
- Subscribing: express consent to start at once (Directive 2011/83/EU art. 16(m)), then a Stripe Checkout subscription
  (€4.99 VAT included, monthly). Each paid month gets a BooksAtlas invoice at 21% Dutch VAT as a digital service,
  keyed by the Stripe invoice id; it never counts toward an author's 81% share.
- Cancel online at any time (cancel at period end; "Keep my subscription" undoes it). Deleting the account cancels the
  subscription in Stripe first. "Download my data" includes the trial and subscription state.
- Stripe is the source of truth. The webhook (`customer.subscription.created/updated/deleted`, `invoice.paid`) keeps the
  copy current; when a renewal date passes without news, the page asks Stripe once and issues any missing invoice.
- Until the migration has run, nobody is locked out.

## Owner actions

1. Run `artifacts/api-server/src/bookatlas/db/migrations-2026-12-27-inner-atlas-plus.sql` in Supabase.
2. In Stripe, add these events to the existing BooksAtlas webhook: `customer.subscription.created`,
   `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`.

## Also in this change

- Pure tones 174, 285, 396, 417, 432, 528, 639, 741, 852 and 963 Hz, each computed sample by sample from sin(2πft)
  (ambient.test.ts; measured in Chrome: on frequency, everything else at -154 dB). Each shows its traditional meaning,
  labelled as tradition, not science; no health claims.
- If sign-in never loads, Inner Atlas shows the sign-in screen after 8 seconds instead of a blank page.
