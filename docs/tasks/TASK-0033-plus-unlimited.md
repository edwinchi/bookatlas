# TASK-0033: BooksAtlas Plus Unlimited, and every way BooksAtlas earns

Owner request, 2026-12-31: replace the "membership is a demo" message with a real monthly subscription, renewed every 28 days, that opens all books and services; readers register at least before they read free books; every finished audiobook shows in the Audiobook Collection; outline all revenue methods.

## Who can open what

| | Visitor | Free account | Plus Unlimited |
|---|---|---|---|
| Price | €0 | €0 | €9.99 every 28 days (13 payments a year) |
| Free books | preview | whole book | whole book |
| BooksAtlas's own paid books and their audiobooks | preview | preview | whole book and audiobook |
| Audiobooks of the free classics (€3.69 to €9.99 each) | preview | preview | whole audiobook |
| Paid books of other authors | preview | preview | preview, unless an administrator marks them Plus |
| Reading Companion, voice companion, Matchmaker, Live Search Radar | no | no | yes |
| Inner Atlas | no | 13-day trial, then €4.99 a month | included |

Not part of Plus: books sold by other shops, printed books, and services for authors (audiobook production, print packages, launch packages).

**Other authors.** Their books are sold for them at 81% of each sale and they have agreed to nothing else. Opening their paid books to members needs their consent and a payout per read, so the code never does it by itself. On 2026-12-31 every book on sale is BooksAtlas's own.

## How it works

- `/plus`: what is included, subscribe, renewal date, cancel and keep. Linked from the Plus tab, the book page, the end of a preview, the members' tools and Inner Atlas.
- `api-server/src/bookatlas/plus/unlimited.ts`: Stripe subscription of 999 cents every 28 days (`interval: day, interval_count: 28`), consent to start at once, a 21% VAT invoice per payment, cancelling at the end of the paid period.
- Access is checked on the server (`readerAccess`, `audioAccess`, the `/api/ai` check, Inner Atlas). A failed lookup means the preview, never an error.
- Members can still buy a book to keep. Two paid checkouts at once: the second subscription is stopped and logged as `membership.duplicate`, so its payment can be refunded.
- Deleting the account ends the subscription in Stripe first. "Download my data" includes the membership.
- When the catalogue loads, the owner's own books on sale without a Plus choice are marked Plus once (`markOwnTitles`). An administrator's choice in the Manager is never changed.

## Audiobook Collection

All six finished audiobooks were in the collection when checked on 2026-12-31 (174 readable books compared). The page looked empty because the first search after a quiet period took seconds. It now opens with the finished audiobooks the home page already loaded while the full list arrives.

## Every way BooksAtlas earns

| # | Method | Price | BooksAtlas keeps | State |
|---|---|---|---|---|
| 1 | BooksAtlas Plus Unlimited | €9.99 every 28 days | all of it, less VAT and payment fees | this task |
| 2 | Inner Atlas Plus | €4.99 a month after 13 days | all of it, less VAT and payment fees | live |
| 3 | BooksAtlas's own eBooks and audiobooks | set per book | all of it, less VAT and payment fees | live |
| 4 | eBooks of other authors | from €1.99, set by the author | 19% commission | live |
| 5 | Audiobook add-ons of other authors | from €2.49, set by the author | 19% commission | live |
| 6 | Audiobooks of the free classics | €3.69 to €9.99 by length | all of it | live |
| 7 | Audiobook bundles: Morning Habits, Ten Great Classics | €4.99 and €19.99 | all of it | on sale when their recordings are finished |
| 8 | Audiobook production for authors | €49 to 60,000 words, €99 to 150,000; Complete +€40 | all of it | live |
| 9 | Print-ready and Premium packages | €99 and €249 | all of it | on request |
| 10 | Dutch launch bundle | from €129 | all of it | on request |
| 11 | Launch packages, Silver and Gold | €29 and €199 | all of it | reservations only |

€9.99 is €8.26 without 21% VAT: €107.33 per member per year (13 payments) before payment fees. 100 members are about €10,733 a year.

## Before it can take payments

1. Run `artifacts/api-server/src/bookatlas/db/migrations-2026-12-31-memberships.sql` once in the Supabase SQL editor. Until then the page says that subscriptions open shortly and nobody can pay.
2. In Stripe, add these events to the BooksAtlas webhook: `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`. Without them renewals are only noticed, and invoiced, when the member next visits.

## Withdrawal in the first 14 days

A member can withdraw on the Plus page within 14 days of the first payment and pays only for the days used; the rest is
paid back through Stripe and an email confirms it. Partial refunds do not make a corrected invoice by themselves.
Inner Atlas Plus still says that the 14-day right ends at once: have an adviser check both texts.

## Known limits

- A book saved for offline reading stays on that device after the membership ends.
- VAT is charged at 21% for the whole membership. Ask the accountant whether part of it may use the 9% rate for books.

## Tests and rollback

- `plus/unlimited.test.ts`, `innerAtlas/plus.test.ts`, `auth/accountMove.test.ts`, `auth/navigation.test.ts`.
- Rollback: revert the commit; cancel running subscriptions in Stripe first. The table can stay.
