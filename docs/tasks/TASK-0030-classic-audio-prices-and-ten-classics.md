# TASK-0030: Classic audiobooks priced by length, and the "Ten Great Classics" bundle

Owner request, 2026-12-30.

## Prices

A narrated free classic's audiobook, bought on its own, was a flat €2.49. It is now priced by length, VAT included:

| Pages (250 words) | Words | Price |
|---|---|---|
| up to 100 | up to 25,000 | €3.69 |
| 101–200 | up to 50,000 | €4.69 |
| 201–300 | up to 75,000 | €5.69 |
| 301–400 | up to 100,000 | €6.69 |
| 401–600 | up to 150,000 | €7.99 |
| over 600 | over 150,000 | €9.99 |

- The rule (`classicAudioPrice`, `classicAudioPriceFor`) is in lib/bookatlas-catalog/src/data/bundles.ts. It uses the narration's word count, or the listening time at 160 spoken words a minute when the count is unknown.
- New narrations get this price when they finish (narration/service.ts listNarrated).
- Classics still at the old €2.49 are repriced when the catalogue loads, and saved once (`withClassicPrices`, server.ts).
- Authors' own minimum (€2.49) and prices set by hand are unchanged.

Market check, 2026-12-30: human-narrated audiobooks sell for about $7–30 by length (ACX guidance). Free volunteer and computer-read versions of the same classics exist (LibriVox, Project Gutenberg, Google Play), so these prices stay well below that.

## Ten Great Classics bundle (€19.99)

The 10 books: Pride and Prejudice, Jane Eyre, Wuthering Heights, The Adventures of Sherlock Holmes, Dracula, Frankenstein, A Tale of Two Cities, Treasure Island, The Picture of Dorian Gray and The Time Machine.

- The bundle appears in the store once the first of them is narrated, showing how many are ready. It goes on sale when all ten are narrated.
- The ten books were added to the end of the local narrator's queue (tools/local-narrator/app-settings.json, not in git).
- Titles and text are in nl/fr.

## Checks

- narration/classicPrices.test.ts: price steps, the one-time repricing, and the bundle's ids against their Project Gutenberg numbers.
- Full suite and typecheck pass.
