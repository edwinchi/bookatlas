# TASK-0021: Social media kit for authors

Owner request (2026-12-22): let authors share their books on social media, as a feature that can be switched on and later sold as a paid feature.

## What was built
- **Author page (Publish):** a "Social media kit" panel for the author's own published books.
  - Post pictures drawn in the browser: square 1080 × 1080 (Instagram, Facebook), story 1080 × 1920 (stories, TikTok), wide 1200 × 630 (X, LinkedIn). The cover is never cropped. 3 headlines, 3 colour themes. Download, or share the picture from a phone.
  - A caption for Facebook, Instagram, X, LinkedIn, TikTok and WhatsApp, which the author can edit: an opening line, the synopsis's first sentence and hashtags from the genres. X captions stay within 280 characters. Instagram and TikTok get "link in my bio", because they don't open links in posts.
  - A separate link for each app: `/books/<id>?via=author&ch=<app>`.
- **Server:** `GET /api/author/social-kit` (signed in) returns whether the kit is on and the author's published books (public fields only, the site's own covers only).
- **Switch:** `SOCIAL_KIT` server variable.
  - unset/`off`: administrators only (test on the live site);
  - `on`: every signed-in author;
  - `paid`: reserved; administrators only until payment for it is built.
- **Text:** nl and fr in `locales/*/social.json`.

## Not built (needs sign-off)
- **Paying for it:** Level 2, payments. Needs a product, an entitlement and checkout.

## Tests
- `artifacts/bookatlas/src/components/share/socialKit.test.ts` covers captions, links, hashtags, X length, app addresses and layouts.
- `artifacts/api-server/src/bookatlas/social/socialKit.test.ts` covers the switch and the book fields.
- The pictures were rendered in headless Chrome and checked by eye: long titles, no cover, story text spacing.

## Visit counts per app (2026-12-22, owner request "build the visit count")
- **Table:** `bookatlas_social_visits` (book, app, day, count) and the function `bookatlas_count_social_visit`, in `db/migrations-2026-12-22-social-visits.sql` (also in `schema.sql`). The owner runs it in Supabase. Until then nothing is counted, and the kit says "Visit counts are not switched on yet".
- **Counting from the browser, not the server:** book pages are cached at the CDN for 5 minutes, so the server misses repeat visits, while robots that fetch link previews run no scripts. The app sees `via`/`ch` on a `/books/<id>` page, posts `/api/social/visits` once, then removes them from the address, so a reload or a re-share is not counted again. Nothing is stored on the visitor's device.
- **Apps counted:** the six apps; `link` for the author's plain share link; `readers` for links readers share (`via=share` or `quote`).
- **Public route:** rate-limited to 30 a minute per address. It accepts only real catalogue books and known apps.
- **The kit shows:** the last 30 days for the chosen book, with the total and one bar per app.
- **Tests:** `social/visits.test.ts`, which covers which app a link came from, the 30-day sums, counting without a database, the access rules, and both routes on a test server.
