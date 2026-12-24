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

## Follow-up (same day): packages and comparison

Owner: "yes, 49 euros standard and 89 euros complete. push it, $99 up to 150k, add this as sales speech …".

- Prices (server `narration/plan.ts` and site `pricing/narration.ts`, kept equal by pricing.test.ts): Standard €49 up to
  60,000 words, €99 up to 150,000, then €5 per extra 10,000; Complete (character voices and the MP3 chapter files)
  €40 more (€89 / €139). The €139 follows the same +€40 rule; the owner set €49, €89 and the €99 band.
- Enquiries carry the package (`tier`); the team email says "Standard/Complete package".
- "How we compare" section with Apple Books, Google Play and Amazon KDP, verified on 2026-12-24 against their own help
  pages (authors.apple.com 4519 and 4973, play.google.com/books/publish/autonarrated, KDP help G3QRL9HQNF273Q2H,
  GJSXT4GZLP4PL62B and terms GWHSFAK69P2537YR). Corrected from the draft: Apple's partners are Draft2Digital, Ingram
  CoreSource and PublishDrive (books in English, eBook on Apple Books); Amazon's beta is invite-only and US-only, Amazon
  "retain[s] ownership in the AVV Edition file", and KDP Select makes the audio exclusive in 90-day periods. Re-check
  the rows when those terms change (CHECKED_ON in AudiobookService.tsx). Competitors are named here on the owner's
  explicit request, as a factual, dated comparison.
- Old €24.99 / Gemini texts replaced in the header menus, pricing page, services overview, submission form,
  index.html (structured data validated) and llms.txt.

## Follow-up (2026-12-25): Dutch launch bundle

Owner: "add the dutch language bundle for 129 and push it". For books in Dutch: a Standard audiobook in the Dutch voice
plus the print-ready package, €19 less than both apart: €129 up to 60,000 words (€49 + €99), €179 up to 150,000
(`launchBundleCents` in pricing/narration.ts, tested against the print package price). A gold band under the packages
opens the request with the Dutch voice and the bundle; the team email and the inbox name it. Owner also decided to keep
the 81% author share (no 70/30).

## Follow-up (2026-12-25): author review requests

Owner: "add the author review request to the bundle orders". Audiobook enquiries in the admin inbox get "Ask for a
review": a mailto with a ready email (Dutch, formal u, for the bundle and Dutch voices; English otherwise) linking to
`/nl#enquiry-review`. That opens the form as a review (enquiry topic `review`): book, name, email, one or two
sentences, and an unticked consent box to use the review with first name and book title in ads and on the site. The
team email says "MAY BE PUBLISHED … (consent given)" or "not for publication"; the inbox shows the same. Nothing is
sent automatically and no review is ever published without consent. Enquiries are deleted after 12 months, so copy a
consented review into the ad material you keep.

## Follow-up (2026-12-25): "Wat auteurs zeggen"

Reviews with consent get "Show on the site" in the admin inbox (`POST /api/manager/book-enquiries/:id/featured`,
refused without consent). `GET /api/author-reviews` (public, cached 5 min) returns only first name, book title and the
words of shown reviews; the strip on the audiobook service lists up to six and is hidden while there are none. Shown
reviews are kept past the 12-month enquiry clean-up, as the consent text says; hide or delete one when the author asks.
