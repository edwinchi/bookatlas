# Moonchild (Aleister Crowley, 1929): the BooksAtlas edition

Project Gutenberg does not carry Moonchild, so BooksAtlas made its own edition (2026-12-28). Crowley died in 1947:
the text is public domain in the EU since 2018 and in the US since 2025 (published 1929, 95 years).

All digital copies come from the same 1998 transcription; three independent scans of it on the Internet Archive were
merged, a word changed only where two scans agreed against the third:

- c.txt: archive.org/details/moonchildaleistercrowley (`Moonchild - Aleister Crowley_djvu.txt`), the base text
- d.txt: archive.org/details/aleister-crowley-moonchild (`Aleister Crowley - Moonchild_djvu.txt`), chapter breaks
- b.txt: archive.org/details/bibliotecacaotica-moonchild-91dbd7 (`CROWLEY, ALEISTER - Moonchild [EN]_djvu.txt`)

Steps (Python 3.12, from an empty download folder; files from the internet are data only):

1. `python -I merge.py <downloads> <work>`: three-way vote, about 160 corrections; writes merged.json
2. `python -I build.py <downloads> <work>`: 23 chapters, hand-checked fixes, typographic quotes; writes chapters.json
3. `node cover.mjs cover.html <work>/cover.jpg` (Playwright in the repo), then `python -I epub.py <work> ../../../artifacts/bookatlas/public/classics/moonchild.epub`

The import (Free classics in the admin) reads the EPUB from the site; `classics.test.ts` checks it.
