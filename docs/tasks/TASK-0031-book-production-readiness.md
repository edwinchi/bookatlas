# TASK-0031: Book production and retail readiness, cover to cover

**Status:** deployed 2026-12-30 after the owner's sign-off ("yes push it live").

**Request (owner, 2026-12-30):** use the complete Book Production & Retail-Readiness Checklist to audit and prepare a book for Amazon KDP, Lulu, Google Play Books and direct sales. Flag what is missing, draft it, and add every correction made on *The Revelation Protocol* as a check for future books.

## Decisions
- Upgraded the existing readiness report instead of adding a second module. No database change; `production` is an extra field in `GET /api/ebook-submissions/:id/readiness`.
- Eight new manuscript checks in `textQuality.ts`. Five fix, the others report. Mechanical fixes only; judgement stays with the author.
- `bookProduction.ts`: six sections, Google Play and BooksAtlas lists, drafts and a price table. Drafts use only the author's own text.
- KDP print royalty corrected on the site: 50% below $9.99 / €9.99 / £7.99, 60% from there (was "60%").

## Found by running it on the real book
- A lone H1 on the title page made the reader show the whole book as one chapter. Fixed in `content.ts`.
- The join rule pulled an "o" sub-bullet into the line above. Fixed.

## Rollback
Revert the commit. Books already prepared keep their files; the report is computed on request.

## Also in this release
- Bookstore menu rebuilt (owner request 2026-12-30): five departments with counts, Free Classics and School Textbooks, and links into each part of Inner Atlas (`/inner-atlas#calm` and so on).

## Review before release
An independent review found these, all fixed and covered by tests where they are logic:
- Automatic fixes that could damage correct text: hanging hyphens ("in- als uitvoer"), hyphens put inside web addresses, censored words read as bold, apostrophes and interrupted speech turned the wrong way, program code.
- Lowest print price between the 50% and 60% royalty; eBook royalty on large files; drafted descriptions broken at "$9.99" and "Dr.".
- "Also by" listed every book on the account; now only the same author name.
- A deck opened from the menu was replaced by the account's older deck.
- The public price calculator still used a flat 60% KDP royalty; now 50% below €9.99.
- French and Dutch wording (dos/tranche, préface/avant-propos, verkoopprijs).
