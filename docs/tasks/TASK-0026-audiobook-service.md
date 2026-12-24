# TASK-0026: Audiobook service, done for you

Date: 2026-12-24. Owner request: "can the reader choose from many voices here? … They will send me the email request for
an invoice for audiobook and I will privately use free Kokoro voice on this computer to do it for them. So I will need
the pdf or ebook to get started, to prepare them their ebook, audiobook and publish it for them. Prepare this service …
package it real good after taking a look at such services from the best providers."

## How the leading services package it (research 2026-12-24)

- Retail auto-narration (Google Play Books, Apple Books digital narration): a choice of voices, the author must hold the
  audio rights, a quality review before release, and narration clearly identified as digital.
- Done-for-you AI narration (e.g. Leanpub): one flat price by book length.
- Audible ACX: strict loudness rules per chapter (peak ≤ −3 dB, RMS −23 to −18 dB, noise floor ≤ −60 dB) and AI
  narration must be disclosed. Not promised here; worth checking before any files are sent to other stores.

## What changed

- `lib/bookatlas-catalog/src/voices.ts`: `NARRATOR_VOICES`, the 15 voices of tools/local-narrator (11 Kokoro English,
  Piper Dutch/Flemish, French, Spanish, Portuguese); the id is the narrator's `--voice`.
- `public/audio/voices/<id>.mp3`: a ~15 s sample of each, recorded on the owner's computer with the same engines and a
  plain passage that follows docs/audiobook-manuscript-rules.md.
- `components/audiobook/VoiceGallery.tsx`: filter by language, play, choose (Radix radio and toggle group).
- `components/audiobook/AudiobookService.tsx` replaces the landing's audiobook section: offer, price (the existing
  narration table), four steps (choose a voice → ask → send the manuscript → we publish), the voices, what is included,
  the rights note and the digital-voice statement.
- Enquiry topic "audiobook" now carries `voice` and `characterVoices` (validated on the server); the team email names the
  voice with its `--voice` id; the admin inbox shows both.
- Author panel under a published book (`NarrationPanel`): voice gallery and "Ask for this audiobook" instead of the
  Gemini two-voice Stripe order. Administrators keep "Narrate free (admin)" and the progress display.
- Services overview text updated (no more Sulafat/Charon for authors).

Level 2 note: the author-facing Stripe order button is gone (owner's explicit instruction: invoice by email). The server
routes are unchanged, so existing orders and the admin flow still work.

## Owner follow-ups

- Invoices: send from your accounting tool; when paid, open the book's "Natural audiobook" panel as admin and start it,
  then run the narrator with the requested `--voice` (and `--cast` for character voices).
- Decide whether finished MP3 chapter files are handed over to authors for other stores (not promised on the site).
