# TASK-0023: New-book e-mail alerts for subscribers

Owner request 2026-12-23: "code the application to send emails or messages of any kind to any subscribers when a book is added by an author".

## What was built
- Readers get a "New books on BooksAtlas" switch next to the weekly summary and streak reminder (reading goals panel).
  Switching it on records explicit consent (time and source `verified_reader_explicit_opt_in`) and the site language
  through the existing `/api/account/reading-updates` endpoint.
- When an author's book is first published (not new versions, not free-classics imports), followers of the author get
  the follower e-mail as before, then every eligible subscriber gets one e-mail about the book
  (`follows/subscriberAlert.ts`), in nl, fr or en, with a one-click unsubscribe link (RFC 8058).

## Safeguards
- Only rows that pass `eligibleReader`: subscribed, not demo data, not suppressed, consent time and source recorded.
  The 1,000 generated `benchmark_generator` rows are demo data and are never mailed.
- Outside `BOOKATLAS_EMAIL_MODE=live`, only the inboxes in `BOOKATLAS_EMAIL_TEST_RECIPIENTS` are mailed.
- Nothing is sent without `RESEND_API_KEY`, `EMAIL_FROM` and `SESSION_SECRET`.
- Followers of the author are not mailed twice.

## Not done
- No mail to the generated demo addresses: they were never given consent, and some may belong to real people.
