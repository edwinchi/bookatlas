# TASK-0017: Free classics (public-domain books in the reader)

**Date:** 2026-12-22 · **Status:** built and tested locally; not deployed (needs owner sign-off), then imported from the admin page

## Request

The owner asked to add the free ebooks and audiobooks listed on studentchat.cc/tools/books to BooksAtlas, then: "get me whatever then is free to publish", hosted in the BooksAtlas reader (not links), both lists below, and "keep all books by Apehgong Edwin Chi most visible".

## What may be published (legal analysis)

- "Free to download" is not "free to republish". Of the ten sites on that page, only **Project Gutenberg** texts and **LibriVox** recordings (dedicated to the public domain by their volunteers) can be republished. The books on Open Library and Internet Archive lending, ManyBooks, Smashwords, BookBoon, Free-eBooks.net and Google Books are in copyright: free to read there, not to copy.
- Internet Archive: an upload says nothing about its rights. Only an old printing (about 1930 or earlier) where every contributor died in 1955 or earlier would do, and the scans make poor ebooks. Used only for LibriVox audio (later step).
- **Rights rule** (BooksAtlas is run from the Netherlands, EU copyright lasts 70 years after death): public domain in the US (Project Gutenberg's check) **and** every contributor in Project Gutenberg's own catalogue (author, translator, editor, illustrator) died in 1955 or earlier. A contributor with no known death year excludes the book, except three cases known from other sources (Olive Gilbert d. 1884; the Tao Teh King is ancient, Legge d. 1897; Mary Seacole's anonymous 1857 editor: anonymous works expire 70 years after publication).
- Excluded on this rule, for example: The Souls of Black Folk and Darkwater (Du Bois, d. 1963), The Art of War (Giles, d. 1958), Siddhartha (Hesse, d. 1962), A Voice from the South (Cooper, d. 1964), Metamorphosis (Wyllie translation), A Room with a View (Forster, d. 1970).
- Project Gutenberg's licence: once its header, licence and name are removed, "you are left with a public domain ebook". The import removes all three, so BooksAtlas publishes its own edition of a public-domain text and does not use the Project Gutenberg trademark on the book. The admin page names the source; the store does not.

## The lists (lib/bookatlas-catalog/src/data/freeClassics.ts)

- **Curated (52):** African and diaspora writers and history (Equiano, Douglass, Booker T. Washington, Harriet Jacobs, Solomon Northup, Phillis Wheatley, Sojourner Truth, Chesnutt, Dunbar, Frances Harper, Ida B. Wells, James Weldon Johnson, William Wells Brown, Mary Seacole, David Walker, Mungo Park, Nigerian folk stories…), ancient Egypt (Budge), wisdom and spirituality (Tao Teh King, Analects, Bhagavad Gita, Dhammapada, Upanishads, Koran, Book of Enoch, Kybalion, Epictetus, Seneca, Plato, Aristotle, Spinoza, Gibran, Tagore, James Allen, Wattles…).
- **Most read (80):** Project Gutenberg's top 100 over 30 days (to 2026-12-22) that pass the rights rule, without partial volumes and duplicates.
- Each entry has its Gutenberg number, title, author, credit (translator, illustrator), first publication year, store category and a one-line description written for BooksAtlas.

## Keeping the owner's books first

- `popularityOf` (catalogQuery.ts) puts every book in the **Free Classics** category 100 points below the rest, so on every sort (featured, bestseller, rating ties, category shelves) the owner's books come first, however well a classic is reviewed.
- Classics are never new releases, editor's picks or bestsellers, and are dated by their first publication (1813, 1845…), so they sort last under Newest and never reach the hero or On sale shelves (they are free).
- They have their own shelf, **Free classics**, placed after the African, Consciousness and Recommended shelves, and their own category.

## How it works

- `api-server/src/bookatlas/ebookPrep/classics.ts`:
  - downloads from Project Gutenberg's official bulk mirror (gutenberg.pglaf.org): the illustrated EPUB when at most 8 MB, otherwise the text edition (both have the original cover);
  - cleans it: removes the header and licence (new and old file layouts), printed page numbers, the printed contents and list of illustrations, captions inside chapter headings; picks the chapter level (the first heading level used at least five times);
  - checks it: at least 1,000 words, no paragraph naming Project Gutenberg, and at most 4.2 MB of text (the reader sends a book in one response and Vercel caps responses at 4.5 MB);
  - stores it like a published submission (`books/<id>/content.json`, images, `cover.jpg`) with id `atlas-ebook-<8 hex of sha256("gutenberg:<n>")>`, price 0, publisher "Public domain".
- Routes (administrators only, default policy): `GET /api/manager/classics` (how many are in the store) and `POST /api/manager/classics/import` (up to three books per call, starting new ones only in the first 15 s, so a call stays inside the 60 s function limit).
- Admin page, Publishing tab: **Free classics** panel (`FreeClassics.tsx`) with "Import N books": it calls the import until none are left, shows progress and lists any book not imported with the reason. Texts in English, Dutch and French (`i18n/locales/*/classics.json`).
- Readers: a free book opens in full for signed-in readers and as a preview otherwise; device-voice listening and translation work as for any book.

## Threat model

- Import routes are admin-only (policy default), and the import only fetches the fixed list from one fixed host; no user-supplied URL is fetched.
- Downloads are size-bounded by the HEAD check and a 30 s timeout; EPUB files go through the existing unpacker (safe paths) and the reader's tokenizer (no HTML reaches readers).
- Re-running is idempotent: books already stored are skipped; the same Gutenberg number always gives the same id.

## Tests

- `ebookPrep/classics.test.ts` (8 tests): boilerplate, licence, page numbers and printed contents removed; caption trimmed from chapter titles; old `<div>` layout cut at START/END; chapter-level rule; unique ids in the reader's format; a classic is free, dated by first publication, never new or picked; classics rank after the owner's books on featured, bestseller and newest; import routes are admin-only.
- Full suite: 354 tests pass; typecheck clean; API and web production builds pass.
- Dry run against the real mirror (nothing stored): Pride and Prejudice 63 chapters, War and Peace 367, The Koran 118 (one per sura), The House Behind the Cedars 35, Clotel 30, The Book of the Dead with its 66 illustrations; no Project Gutenberg text or page numbers left in any. The Complete Works of Shakespeare (5.2 MB of text) is refused as too long and reported on the admin page.

## Rollout

1. Owner signs off; push to main (production deploy).
2. Owner opens Admin, Publishing, **Free classics**, clicks **Import 132 books** and keeps the page open (a few seconds per book).
3. Check the store: the owner's books first on Featured, African and Consciousness; the Free classics shelf below; open two classics signed in and signed out.

## Fix 2026-12-22: slow mirror (resumable download)

- On the first import, eight books failed with "The book could not be prepared": Life and Times of Frederick Douglass, Twelve Years a Slave, The Black Man, Mrs. Seacole, Travels in the Interior Districts of Africa, Ikom Folk Stories, The Book of the Dead, Egyptian Ideas of the Future Life. Cause: the bulk mirror was delivering about 10 KB/s, so even books under 1 MB did not arrive within one 60 s server call (the same files, already downloaded, prepare in 1 to 2 s).
- The main gutenberg.org site is fast but forbids automated access (IP block), so it is not used.
- Downloads are now resumable: each call downloads for up to 35 s, saves what arrived in private storage (`classics-downloads/<n>/`), and the next call asks for the rest with an HTTP Range request (If-Range on the ETag, so a changed file starts again). The parts are removed once the book is assembled.
- The admin panel shows "Downloading <title>: N%", treats a download that stops moving for three requests as failed, retries failed books once at the end of a run, and a new run retries all earlier failures. Timeouts now say so instead of "could not be prepared".
- Tested: two new unit tests with a fake slow mirror (continue with Range; restart when the range is ignored); against the real mirror, Egyptian Ideas of the Future Life (1.3 MB) arrived over four 35 s calls and prepared cleanly (47,837 words, 18 illustrations, cover).

## Later

- LibriVox human-read audiobooks for the classics that have one (public domain, hosted on archive.org).
- Books over 4.2 MB of text (Complete Shakespeare, Casanova's memoirs, possibly Les Misérables and Montaigne) need the reader to load a book in parts.

## Fix: long books (2026-12-22)

The Complete Works of William Shakespeare (5.2 MB of text) and The Memoirs of Jacques Casanova (6.5 MB) were refused because the reader received a whole book in one response, and Vercel caps responses at 4.5 MB.

- `GET /api/reader/catalog/:id/content?from=N` now returns the chapters from N that fit in 3.5 MB, plus `next`, the index where the following piece starts (`contentPiece`). Without `from` it returns the whole book as before, for readers still running an older page.
- `ebookApi.readerContent` fetches the pieces in turn and joins them, so the reader, the offline copy and class quizzes get the whole book.
- The import limit is now 20 MB of text. Storage and narration read the stored file directly, so they never had the 4.5 MB limit.
- Tests: `ebookPrep/contentPiece.test.ts`.
