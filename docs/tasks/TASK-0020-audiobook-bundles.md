# TASK-0020: audiobook bundles ("Morning Habits")

Owner request 2026-12-22: sell narrated free classics as a low-price audiobook bundle.

- Data: `lib/bookatlas-catalog/src/data/bundles.ts` (AUDIO_BUNDLES; Morning Habits, 11 classics, €4.99).
- A narrated free classic gets an audiobook price of €2.49 (MIN_AUDIO_PRICE) when its narration finishes
  (narration/service.ts listNarrated); its eBook stays free.
- The bundle is the product `bundle-…` (narration/bundles.ts). It is on sale only when every audiobook in it is; it
  goes through the normal cart and checkout (Stripe, crypto, mobile money) via `withBundles` in server.ts.
- A paid bundle counts as a purchase of each `<bookId>.audio` (payments/purchases.ts), so access, "Owned" and
  refunds work without a schema change. Revenue of classics has no author share (no submission).
- Store: `GET /api/catalog/bundles` (public) and the AudioBundles card on the home page, shown from the first
  narrated book on, with progress until the bundle can be bought. nl/fr texts in classics.json.
- Approval: Level 2 (payments). Built on the owner's request; deploy after sign-off.
