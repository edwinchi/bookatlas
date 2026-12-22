# TASK-0022: Lighter narration reads and a local database copy

Owner request (2026-12-23), after the database outage of 2026-12-22 (about 22:30 to 23:00 UTC). In that half hour, every database request from the site timed out ("upstream request timeout") until the Supabase API recovered.

## Why the database was loaded
Each narration keeps one entry per part in a single `segments` list: 1933 entries, about 200 KB, for THE COMING LIGHT. Several frequent requests read that whole list from up to 20 rows:
- the narrator window, every 15 s, day and night: it read every open narration in full;
- the author's narration panel and the admin queue, every 15 s while open;
- every reader who opens an audiobook.

## Changes
- **Light status reads:** `forBook`, `latestForBook` and the status check in `GET /api/narration/books/:id` read only the small columns (`LIGHT_COLUMNS`, `getNarrationRow`). The part list is fetched for one narration, and only where it is used.
- **Finished audiobook cache:** the finished narration readers hear is kept for 60 s per server instance (`finishedForBook`). A narration that finishes clears it (`markNarrated`).
- **Narrator list:** it reads only the first part's provider (`listWithFirstPart`). A narration has one voice throughout, because `claimLocal` refuses to mix voices.
- **Narrator window:** it refreshes the book list every 60 s instead of every 15 s.
- **Not changed:** each uploaded part still rewrites the narration row. A separate parts table would end that, but it is a schema change (Level 2) and was not built.

## Local copy
- **Script:** `scripts/backup-database.mjs`. It reads (never writes) every `bookatlas_*` table through the Supabase API and writes, outside the repository:
  - `tables/*.json`;
  - `restore.sql` (schema.sql plus every row; invoice numbering continues from the copy);
  - `manifest.json`.
- **Stored files:** `--files` also copies the private storage bucket, fetching only new or changed files.
- **Requirements:** `SUPABASE_SERVICE_ROLE_KEY` in `.env.local`, which the owner adds; it never goes in chat or a commit.
- **Privacy:** the copy holds personal data and must stay private.

## Tests
- **New:** `narration/lightReads.test.ts` checks that lists and status checks carry no part list, and that the narrator list still knows the voice.
- **Full suite:** 386 tests pass and the typecheck is clean.
