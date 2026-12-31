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

# Second round (2026-12-31): the hourly stalls

Owner request ("fix database"), after the exam list failed for 39 seconds while the database did not answer. The logs of 30 and 31 December showed timeouts in most hours.

## Why
- **Every new server instance read the whole shop.** All 320 books with their sample chapters (6.7 MB; without chapters 0.3 MB), users, subscribers and campaigns, before answering anything, even one cover picture. In the minute before most stalls, 14 to 54 instances started at once: up to about 360 MB asked of the database.
- **Timed-out reads were repeated.** The Supabase library repeats a failed read three times by default. With the 8-second limit a visitor waited up to 39 seconds and a struggling database got four times the work.

What starts those bursts every hour is not known; it looks like one visitor opening the whole homepage.

## Changes
- **Nothing is read at start-up.** `server.ts` loads the shop's lists (`loadShop`) when an administrator opens a page that uses them, once per instance. Pages with their own tables (`OWN_TABLES`) skip it. When it cannot be read, the page says so (503) instead of continuing with the demo books.
- **A signed-in reader costs one look at their own row** (`readSubscriber`, `readUser`). A profile or opt-out that could not be read is never overwritten; an opt-out that could not be saved says so.
- **The demo readers and subscribers** exist only on the local stack, never in production.
- **The catalogue checks** (coming-soon titles, new recommended books, corrected shop links, own titles in Plus) run when an administrator's page loads the shop and in the daily schedule (`/api/internal/narration/cron`, 08:15 UTC). **After adding recommended books in the code, open the Manager Studio once after the deployment** or wait for the next morning.
- **One second try, only for a dropped connection or a 503** (`withOneRetry`); never after a timeout, never for a write.
- **Audiobook bundles** are listed from one small read of the books' list views, instead of every full book twice.

## Tests
`startup.test.ts` runs the real application against a pretend database and counts what it asks for; `db/dbTimeout.test.ts` covers the second try.

## If stalls return
Look in the Vercel logs for `shop.load_failed` and `TimeoutError`, and count "Supabase persistence enabled" per minute (one per new instance). Next step then: the size of the Supabase database server.
