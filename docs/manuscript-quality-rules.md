# Manuscript quality rules (BooksAtlas)

**Owner's rules, 2026-12-29.** Follow these for every book on BooksAtlas: when a book or a new version is uploaded, when its text is edited online, before it is sent to Amazon KDP, Lulu or any other store, when it is translated, and before it is narrated. They come from the full edit of *The Revelation Protocol* (English edition and French translation), where every problem below was found in a real manuscript.

The checks run automatically in the preparation step ([textQuality.ts](../artifacts/api-server/src/bookatlas/ebookPrep/textQuality.ts), wired into the preparation rules in `rules.ts`). A book cannot be published on BooksAtlas without passing through that step. The file the stores get (the KDP / Lulu package), the reader's text and the audiobook narration are all made from the prepared file, so all of them get the cleaned text. In the online text editor the same checks run when the author publishes changes. There, only fixes that stay inside a paragraph are made, because the editor keeps every paragraph in place. Everything else is listed for the author.

For audiobooks, also follow [audiobook-manuscript-rules.md](audiobook-manuscript-rules.md).

## What is fixed automatically

Every change is listed in the preparation report, with the words it touched, in the author's language (English, Dutch, French).

| Check | What it finds | What it does |
|---|---|---|
| `split-paragraphs` | A sentence a PDF or Word export broke over two paragraphs ("…In 12D science, Blood is… To be" / "redeemed by blood is…"), including a hyphenated word ("Heart‑" / "Waves") and a stray footnote number at the start of the second part ("1 thunderings"). | Joins the two parts. Never joins after a full stop, a title to its byline, a Title Case heading to its text, or short lines (verse, lists). |
| `editor-notes` | Notes to the editor left in the book: "(DUPLICATE — … cut one block or merge)", "(RECAP — … consider cutting)", "(Recap removed — …)", "(NOTE — … near-duplicate …)", "[TODO]", "[TK]". | Removes the note. A paragraph that is only a note is removed. Fill-in blanks that belong to a practice ("[Insert Name of Pattern]") stay. |
| `chat-leftovers` | Lines a writing assistant said to its user: "Let's dive in!", "Would you like me to…?", "Let me know if…", "I hope this helps", "As an AI…", "Are you ready for the Third Trumpet, where…?", and stutters such as "Let us proceed to to proceed to", "Let is proceed", "the the". | Removes the chat line. "Are you ready for/to move into X, where Y?" becomes "Next comes X, where Y." A doubled word is said once. |
| `repeated-paragraphs` | The same paragraph (100+ characters) printed twice within about 40 paragraphs. | Removes the later copy. Quotations (scripture quoted again) and numbered steps are never removed, because removing a step from a different practice would leave it incomplete. |
| `repeated-sentences` | The same sentence printed twice inside one paragraph ("It makes you blink… It makes you blink…"). | Removes the second copy. |
| `orphan-credits` | Picture credits or descriptions with no picture next to them ("Image by Shutterstock", "Image left: An ornate golden chalice…"). | Removes them. A credit next to a picture stays. |
| `step-numbering` | A numbered practice that repeats or skips a number (1, 1, 2, 3 or 1, 2, 4). | Renumbers it 1, 2, 3, 4. A number going down (two lists in a row) is left alone. |
| `broken-links` | Web addresses missing "//" ("https:booksatlas.shop"). | Repairs them, in the text and in the link. |
| `glued-steps` | Two steps printed in one paragraph ("2. Audit… 3. Accept the Reward: …"). | Puts the second step on its own line. |
| `broken-hyphens` | A stray space after a hyphen ("self- judgment"). "Pre- and post-war" and Dutch "voor- en nadelen" are correct and stay. | Closes the space. |
| `glued-words` | English compounds that lost their hyphen in a PDF ("selfawareness", "highfrequency"). | Restores the hyphen. |
| `markdown-leftovers` | `**bold**`, `*italic*`, `# heading` marks and a stray ">" before a quotation. | Turns them into real formatting. |
| `typography` | Straight and curly quotation marks mixed (English), loose dots "..." and double hyphens "--". Inch marks (6" x 9") stay. | Sets “ ”, ’, … and — throughout. |

## What is reported for the author (left as written)

- **A paragraph that appears more than once far apart**, or a repeated numbered step: "check whether every copy should stay". Some repeats are deliberate (a refrain, an affirmation used at the start and the end).
- **A paragraph that nearly repeats one shortly before it** (the same point rewritten in other words, like the summary of the six seals told twice in *The Revelation Protocol*). One version should usually go; the author chooses which.
- **A sentence repeated inside a paragraph that could not be removed safely** (it crosses formatting).
- **Chat questions that cannot be rewritten safely**, such as "Are you ready to transition from … ?", "I am excited to dive deeper…", or "Let us proceed to me to synthesize…". Rewrite them as part of the book.
- **Editor's markers left in the text**: "consider cutting", "DUPLICATE", "TODO", "[citation needed]", "[placeholder]".

- **Headings glued to their first sentence** ("The Great Airing Out What emerges from the abyss…").
- **References to something outside the book**: "as defined in your diagnostic", "the network you researched", "the transcript", "the speaker says".
- **A picture that is not there**: "as shown in the image", "the diagram above".
- **Unfinished sentences**: a long paragraph that stops on a comma or a small word.
- **Bible references that do not exist** (Revelation 21:28; the chapter has 27 verses).

## Directives for whoever edits a book (people and assistants)

When editing, proofreading or translating a book for BooksAtlas, also check by eye what a program cannot:

1. **Repeats in other words.** The same explanation, practice or summary told twice, a few paragraphs or pages apart. Keep the clearer one in every language edition, so the editions stay the same book.
2. **Garbled scripture and quotations.** Compare quoted verses with the source ("a crown was given saw and:" should be "a crown was given unto him:"). For French use Louis Segond 1910 (public domain), for Dutch the Statenvertaling (public domain), and keep the author's wording where the commentary builds on it.
3. **Misspelled names and terms** ("Gozhen" → Goshen, "stargets" → stargates). Keep a glossary of fixed terms per book and per language.
4. **Wordplay that only works in one language** ("Trump-et", "FEAR = False Evidence Appearing Real", "Te-lie-vision"). In a translation, keep it with a short explanation in brackets.
5. **Quotes attributed to a person** that also appear as the author's own words, or that cannot be confirmed. Flag them for the author; do not invent sources.
6. **Facts that may be wrong.** Flag them for the author, for example "Jewish physicists describe the Big Bang" (the theory was first proposed by Georges Lemaître). Do not change the author's claims silently.
7. **Front matter.** The ISBN belongs to one edition and one format only. The website address must be written in full (https://booksatlas.shop). The copyright year must match the one entered at upload.
8. **Every change goes into both editions.** A repeat removed from the French is removed from the English too, and the other way round. Note each change in the book's change list (for *The Revelation Protocol*: `Français/GLOSSAIRE.md`).
9. **Formal address.** Dutch uses "u", French uses "vous".
10. **Never rewrite the author's meaning.** Fix what is broken (repeats, splits, notes, leftovers, typos). Report what is a matter of judgement.
11. **Claims about living people and events** (from Revelation 13). Check each at the source. Attribute contested claims to whoever makes them, mark opinion as the author's own ("in my view"), quote people word for word or not at all, and say when a complaint is anonymous or unproven. Being named in a document proves nothing. Put numbered notes in the text and "Notes and Sources" at the end of the chapter.
12. **Blocks in the wrong chapter.** Commentary on Revelation 17 or 18 stood inside chapters 11, 12 and 15. Move it to the verses it explains.
13. **Tables scrambled by a PDF.** Rebuild them row by row.
14. **Never guess the end of a cut-off sentence.** Look it up in an earlier version, or ask the author.
15. **Open every web address and send a test email** before printing. *The Revelation Protocol* printed a domain that did not exist.
16. **Read the cover image word by word.** Image tools garble words, names, web addresses and ISBNs and leave a mark in the corner. The barcode, the printed ISBN and the store ISBN must be the same number.

## Front cover to back cover

The readiness report ([bookProduction.ts](../artifacts/api-server/src/bookatlas/ebookPrep/bookProduction.ts), owner checklist 2026-12-30) checks the front cover, front matter, main body, back matter, back cover, and the files and metadata for Amazon KDP, Lulu, Google Play Books and BooksAtlas. It drafts what is missing from the author's own words: title page, copyright page, review invitation, other books, back-cover text, the Amazon description in HTML and seven search phrases. It never invents a biography, a quote or a review. Prices use Amazon's published tables; check them again when Amazon changes its rates.

What a program cannot see is marked "Verify": the words on the cover, the page layout in print, and the facts.

## When a book is uploaded

1. The preparation step runs every check above, fixes what it safely can, and re-checks (up to 5 rounds).
2. The author sees the report: what was corrected, and what to check themselves.
3. Only the prepared file is published on BooksAtlas and offered for KDP, Lulu and other stores. The original upload is never sent anywhere.
4. A new version of a published book goes through the same checks; older versions are removed once the new one is published.
