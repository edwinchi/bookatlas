# TASK-0032: "Your audiobook is ready" email

Owner request, 2026-12-30: email authors the moment their narration finishes, with a "Set your audiobook price" button.

A finished audiobook is included with the eBook until its author sets a price, so an unpriced one earns nothing extra.

## What happens

- When a book's first narration finishes (in the cloud or on the owner's computer), its author gets one email in their site language (en, nl, fr). `narration/readyEmail.ts`, called from `markNarrated` in `narration/service.ts`.
- The button opens `/user-portal?view=publish&audiobook=<book id>`. Signed-out authors sign in first and then continue there. The book's price box scrolls into view with "Sell it as an add-on" chosen. Nothing changes until they press Save.
- Someone signed in with another account sees a message saying so.

## Not sent

- a book recorded again (an earlier narration of it was finished), or an audiobook that already has a price;
- free classics (no author account) and books whose author deleted their account;
- narrations that finished more than 23 hours before the daily check first runs.

It is a service message about the author's own order, so it has no unsubscribe link. Resend's idempotency key (`audiobook-ready/<narration id>`) prevents a second copy, with one retry on a network or server error, and the daily narration job checks the last 23 hours again (`catchUpFinished`). A failed email never stops or fails a narration.

## Also fixed

- The address after signing in had a double slash at the site root (`//user-portal`), which shows "Page not found" (`readerReturnUrl`). This also affected returning to the cart and the library.
- "Publish" after signing in opened the library: the return address dropped `view=publish`.
- The return address was lost on later sign-in steps such as the password or code (`signInIntent`).
- The audiobook's price stays reachable while a new version of the book is in preparation.

## Settings, checks, rollback

- Uses the existing `RESEND_API_KEY`, `EMAIL_FROM` and `APP_URL`. No database change.
- Logs: `narration.ready_email_sent`, `_rejected`, `_failed`, `_unconfigured` (never the address).
- Tests: `narration/readyEmail.test.ts`, `auth/navigation.test.ts`, `tests/e2e/audiobook-sale.test.ts`.
- Rollback: revert the commit.
