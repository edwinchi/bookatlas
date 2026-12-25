# TASK-0027: Inner Atlas (affirmations), phase 1

Date: 2026-12-25. Owner: "build phase 1 and push it, I should be able to choose how many times I want affirmation to
repeat" (after the plan: name "Inner Atlas", six decks first).

## What it is

`/inner-atlas` (and /nl, /fr): affirmations for every part of life, written by BooksAtlas in English, Dutch and French.

- Six decks (Calm, Confidence, Money & work, Writers & creators, Health, Hard days), eight statements each, each in
  three tiers (Belief Bridge): grounded truth → bridge → peak identity. Starting where belief is easy answers Wood,
  Perunovic & Lee (2009): repeating statements people do not believe can make them feel worse.
- Check-in (Grounded / Tense / Scattered / Flow + energy) swaps to the Calm deck, the grounded tier and slower breathing
  when tense or scattered; never pushes past the tier a statement has earned.
- Spotlight: one statement, with a breathing ring (box, 4-7-8, long out-breath from reading/breathing.ts), still for
  reduced motion.
- "How true does this feel today?" 1–5; after 4 or 5 on three different days the next tier is offered.
- Repeat: 1, 3, 7, 11, 21, 33 or any number up to 108; "Read it to me" (device voice, counts aloud) or "I said it"
  (tap to count); the chosen count is remembered.
- Background sound (Web Audio): brown noise, 432 Hz or 963 Hz tone, volume; no health claims.
- Today I prove this by… / Tonight: where did this show up? / A win to remember → "Your proof".
- Look follows local time: warm morning, clear day, indigo evening.
- Everything is saved on the device (localStorage, one year). No AI in names or copy.

Linked from the header's "Read smarter" menu. Phase 2: account sync (migration + API), proof from reading data, heatmap,
export/delete. Phase 3: own-voice recording, narrator-voiced decks, more decks.

## Phase 2 (2026-12-25)

- Account sync: table `bookatlas_inner_atlas` (migration `db/migrations-2026-12-26-inner-atlas.sql`, also in schema.sql;
  RLS on, service role only). GET/PUT `/api/inner-atlas` for signed-in readers (policy 'reader', rate limit 60,
  body 512 kb, every field checked by `innerAtlas/sanitize.ts`). Written notes are sealed with `PAYOUT_ENCRYPTION_KEY`.
- The device and the account merge (ratings and notes are joined, the higher tier wins), then save 1.5 s after a change.
  Until the migration is run the page says sync will be switched on soon and keeps working on the device.
- Proof also shows books finished and the reading streak from the reader's own reading data.
- Resonance: 30/90-day grid of how true statements felt, plus the decks that feel most true lately.
- Account export includes Inner Atlas; account delete erases it; account move carries it over.
- Owner action: run the migration in Supabase.

## Your own statements (2026-12-25)

- "My own" deck: type a statement, paste several (one per line; list marks are removed) or upload a .txt/.md file
  (under 200 KB). Up to 100 statements of 300 characters; duplicates are skipped; each can be removed.
- Stored as entries of kind 'own' (no database change): sealed like the notes, synced with the account, kept until
  removed (notes still go after a year), never shown as proof. Server keeps up to 100 own and 500 notes separately.
- Own statements have one version (no Belief Bridge tiers); rating, repeat, read-aloud and the resonance grid work
  as for the built-in decks. Ratings use "mine:N" and numbers are never reused after a removal.
- Sync reliability: a database timeout is now an error (503), not "not switched on"; only a missing table is. The page
  retries (3 s, 10 s, 30 s, 60 s, and when the connection returns), always loading and merging the account's copy before
  saving, and says so in the footer meanwhile. Checked against the live database with a test id (saved, read, exported,
  erased).

## Printable cards (2026-12-25)

- "Print as cards" on every deck: the reader's own statements, or the deck at the tier each statement has reached,
  eight cards per A4 page with dashed cut lines (PrintCards.tsx). Only the sheet prints; "Save as PDF" keeps a copy.
- Free for now. A paid version (€4.99) needs its own Stripe sale kind, invoice line, VAT, withdrawal waiver and a
  record of the purchase: a Level 2 payments change, waiting for the owner's choice.
