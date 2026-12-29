# TASK-0029: Recorded voice for Inner Atlas scripts

Owner request, 2026-12-30: add the two natural-voice English recordings ("Ancestral sovereignty" and "Bedtime for children") to Inner Atlas, stored in BooksAtlas Supabase storage.

## What was built

- Recordings were made locally with Kokoro (voice af_heart), following docs/audiobook-manuscript-rules.md, and encoded to 64 kbps mono MP3 (2.75 MB and 1.35 MB).
- Storage: private bucket `bookatlas-inner-atlas`, keys `recordings/blood-code-en.mp3` and `recordings/kids-bedtime-en.mp3`. A public URL is refused.
- `GET /api/inner-atlas/recordings/:id` (signed-in readers, policy `reader`). It applies the same access check as the rest of Inner Atlas (trial, Plus or administrator) and returns a signed link valid for 4 hours, longer than the longest sleep timer.
- ScriptPlayer: a "Recorded voice / Device voice" choice, shown when the script's words are in English. The recording plays through an audio element (so it keeps going with the screen off), loops until the sleep timer ends, fades out over 5 s, and shows lock-screen details.
- nl/fr strings for the new UI and server messages.

## Checks

- Unit tests: `recordings.test.ts` (ids, link lifetime, policy). Full suite passes.
- Browser check against the stored file: plays, shows the stop time, stops cleanly.
