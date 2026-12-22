# TASK-0019: MINESEC school books

**Owner request, 2026-12-22:** add every book on Cameroon's official MINESEC textbook list 2024/2025 (general secondary education) to the BooksAtlas catalog, to make audiobooks and market them to schools and students, especially the literature books. The owner will link each book to its author's or publisher's site.

## Rights

| Group | Books | What BooksAtlas does |
|---|---|---|
| Public domain (every contributor died before 1955) | Silas Marner, As You Like It, Hard Times, The Way of the World, Hamlet, The Rape of the Lock, Chaucer's General Prologue and Franklin's Tale | Hosted free in the reader, as free classics (list `school`); they can be narrated. |
| In copyright | the other 85 titles, including Death of a Salesman (Arthur Miller, died 2005) and the Cameroonian textbooks and literature | Listed as recommended books (availability `elsewhere`): title, author, publisher, class, subject and official price, with a link to where to buy each one. Their text is not hosted, and no audiobook is made without the publisher's written licence. |

## Design

- `lib/bookatlas-catalog/src/data/schoolBooks.ts` holds the list, generated from the official list (`minesec_2024_2025_books.csv`). A title set in several classes is one entry, and the description states the class, subject, publisher and official price as on the list.
- New genres: School Set Books (literature) and School Textbooks (every other subject). There's a homepage shelf, "School books: MINESEC official list", and the recommended reading shelf leaves these books out (`genresNone`, matched in memory and in Postgres).
- `elsewhere.website` and `websiteLabel` hold the author's or publisher's page ("Get it from …"). Until a link is added, the page says the book is available from the publisher and from bookshops. A changed link in the code updates the stored book at start-up (the existing correction step).
- Until the publisher's cover is added, a plain BooksAtlas card (`/covers/cover-to-follow.svg`) is shown. It is not an imitation of the real cover.
- Tests: `catalog/schoolBooks.test.ts`.

## Later

- Covers: when one is added, the correction step must replace the stored card, which today keeps the stored cover.
- Audiobooks of the copyrighted titles: only with each publisher's licence.

## 2026-12-22: nursery and primary books with MeetLearn covers

- Owner request: use the MeetLearn nursery and primary covers (marketitnow/Ads/meetlearn_covers). MeetLearn's product
  list (meetlearn-primary-books.json) does not match its covers (e.g. product 281 is listed as Dove's Elementary
  Mathematics Activity Book 1 but its cover is ASVA's Foundation to Mathematics, Nursery 1), so every title, class,
  publisher and author was read off the cover itself. 89 distinct books; left out: 2 placeholder images, 1 blurred,
  3 too small; shared covers listed once. "NCATDM" on some covers is the approval stamp, not a publisher.
- `lib/bookatlas-catalog/src/data/primarySchoolBooks.ts`, covers trimmed to 400 px in
  `artifacts/bookatlas/public/covers/school/meetlearn-<n>.jpg`. Listed (availability 'elsewhere') with "Get it from
  MeetLearn" (https://meetlearn.com/; its old product pages no longer exist). The school shelf is now "School books
  for Cameroon".
- The cover script (fetch_all_covers.py) found nothing on 2026-12-22: MeetLearn's PrestaShop search is gone (the
  site is now a single-page app) and DuckDuckGo refused automated image searches (rate limit, not worked around).
