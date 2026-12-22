# TASK-0018: Narration code reviewed against the owner's audiobook rules

**Date:** 2026-12-22 · **Status:** built and tested; not deployed (needs owner sign-off)

The owner's rules: [docs/audiobook-manuscript-rules.md](../audiobook-manuscript-rules.md). Every place BooksAtlas turns text into speech was checked against them.

## What was found

| Where | Before | Rule broken |
|---|---|---|
| Studio narration (`api-server/.../narration/plan.ts`, cloud voice and the owner's computer narrator) | Only HTML tags removed; code and tables become a short cue | §1, §2, §3, §4: Markdown markers, `#`, bullets, `* * *`, footnote markers `[12]`, superscripts, URLs, page numbers and lines such as "Insert pause." were sent to the voice; `&`, `%`, currencies, BCE/CE, times, units and Dr./e.g./i.e. were left to the voice |
| Voice direction (`lib/.../voices.ts`) | "Read the supplied script exactly, without additions, explanations, sound effects or background music" | Complies (§5, master prompt rules 22–23) |
| Reader device voice (`reader/useDeviceVoice.ts`) | Read each printed sentence as is | Same as the studio narration |
| Reading programs (`reading/useSpeaker.ts`), narration studio preview, voice companion, reader assistant answers | Read text as is; AI answers can carry Markdown (`**bold**`) | Same; AI answers especially |
| Audio samples (`narration/samples.ts`) | Same as the studio narration | Same |

## What changed

- New shared cleaner `lib/bookatlas-catalog/src/speakable.ts` (`speakable(text, language)`), used by all of the above:
  - removes HTML/XML tags, Markdown headings, emphasis and list markers, decorative separators, footnote and citation markers, superscript numbers, page numbers, URLs and e-mail addresses, and the symbols in §1 (`* # _ ~ ^ | { } \ < > • → ✓ ★ © ® ™`…);
  - drops lines that are only production instructions (§3: "Insert pause.", "See illustration below.", "Page break", "[Illustration: …]"…); a sentence that merely mentions such words is kept;
  - in the book's language (English, Dutch, French) writes `&`, `%`, `+`, `=`, currency amounts (`$`, `€`, `£`, `₦`, FCFA/XAF), BCE/CE, 10:30 AM, units (km, kg…), number ranges (1914–1918 → "1914 to 1918"), `he/she`, and Dr., Prof., e.g., i.e., vs., etc. as words; for other languages only the removals happen (their voices read the signs natively, and English words must not appear in, say, a Swahili book);
  - no look-behind in its patterns, so it also runs on older iPhones (Safari before 16.4) in the reader.
- Studio narration: paragraphs and chapter titles go through the cleaner in the book's language (`bookLanguage`). Whether a paragraph is spoken does not depend on the language, so narrations planned before this change still match their parts.
- Fixed while testing: the chapter title is read with the part holding the chapter's first *spoken* paragraph (a chapter opening with `* * *` lost its title otherwise), also for parts planned before.
- Device voice in the reader: each sentence is cleaned before it is spoken; a sentence with nothing to say is skipped. The page still shows the printed text; word-by-word highlighting is kept when the sentence needed no cleaning, otherwise the whole sentence is highlighted.

## Deliberately not automated

- **Exclamation marks, dashes, semicolons, colons, ellipses** (§1 "usually", "consider"): kept. Changing them changes the author's text ("“Run!” she cried"), and the voice direction already asks for natural delivery.
- **Plain numbers and years** (§4 "consider"): kept as digits. The voices read years and quantities correctly in context; a rule that writes 1789 and 1,500 as words cannot tell a year from a quantity (§4 itself warns about this).
- **Code and tables** keep the owner's earlier decision N6: one short spoken cue ("A table follows in the book."). §3 lists "Refer to the table above" as an instruction to avoid; the cue is a sentence of the audiobook by the owner's choice, not a production note. To change it, say so.
- **The master prompt (§6, an AI rewrite)** is not run automatically: it costs AI time per book and can change wording, against rules 20–21 (do not shorten or alter). It is the right tool for an author preparing a manuscript; it could be offered as an optional "Prepare for audiobook" step later.

## Tests

- `narration/speakable.test.ts` (6 tests): the §1/§2 symbols and markers, §3 instruction lines, §4 conversions in English, Dutch and French, punctuation and numbers kept, no English words without a known language, and the studio narration's actual text for a chapter (title read, separator and instruction skipped, `$5 &` → "5 dollars and", footnote and URL removed).
- Full suite 362 tests, typecheck clean, API and web builds pass.

## Recording published books again (2026-12-22)

Owner request: replace the audiobooks recorded before the rules with new ones that follow them.

- `POST /api/internal/narration/local/redo/:bookId` (narrator computer, NARRATION_WORKER_TOKEN) plans a fresh narration from the book's current text and claims it for the computer from part 1. If a redo is already open, it continues from where it stopped.
- The finished audiobook stays live while the new one is recorded. Readers hear the newest finished narration, so the new one replaces the old when its last part is uploaded.
- Spending is not possible: the redo is held by the computer from the start (`local:` lease, which the cloud step skips), and its cloud budget is 0.
- `npm run narrate -- --redo <bookId>,<bookId>` records the books one after another.
- The old recordings' files stay in storage. They can be removed later, after the owner approves (a Level 3 deletion).

## 2026-12-22: free classics in the redo queue

- Owner request: record How to Live on 24 Hours a Day and Self-Help right after THE COMING LIGHT, with more short
  self-improvement classics, for a "Morning habits" audiobook bundle.
- `createRedo(bookId, ownerFrom)`: a book without a submission is accepted only when the catalogue lists it as a free
  classic; the narration's owner is taken from the first book in `ownerFrom` that has a submission (the author's own
  books in the same queue), so it appears in that author's Narration orders. Anything else stays "Book not found."
- `narrate.mjs --follow-app` (the app passes it) re-reads the queue in app-settings.json before each book and skips a
  book the server refuses (404/422, such as a classic not imported yet) instead of stopping the run.
- Selling the bundle is not built: there are no bundles, and a free classic's audiobook can't be priced yet (pricing
  requires a submission). Level 2 (payments) decision for the owner.
