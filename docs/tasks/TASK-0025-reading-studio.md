# TASK-0025: Reading Studio, friendlier names, footer clean-up

Date: 2026-12-24. Owner requests:
- "under reading intelligence, I want to be able to open any book and read use it there … find a similar case globally …
  Give it an amazing professional presentation"
- Rename "AI Studio" and "AI Matchmaker" to something more human ("BooksAtlas Matchmaker").
- Remove "Single Manager Studio · PIN" from the footer.

## Reading Studio (`components/reading/ReadingStudio.tsx`, `studio.ts`)

Model: immersive readers and reading coaches used in schools (one text, one toolbar). First section of
/reading-intelligence, two steps:

1. Choose what to read: My books (account library, with progress), All books (catalogue search; every book has a free
   preview), Free classics (genre filter), My texts (paste or open EPUB/Word/PDF/HTML/text; kept in IndexedDB on the
   device, up to 30, never uploaded).
2. Choose a tool. Books: Read, Read and listen, Fast Read, Speed check (here, on the book's preview text), AI coach,
   chapter summary, quiz, flashcards, reading aids, text and fonts, read in your language, plus links to family
   reading and class/team reading lists. Books open in the full reader through `/?open=<id>&tool=<tool>&back=ri`
   (App.tsx), so purchases, progress, AI access and listening behave exactly as in the store; closing the reader
   returns to /reading-intelligence#studio in the same language. Own texts: read with aids (bold starts, size, wide
   spacing, clear and dyslexia-friendly fonts), read aloud with the device voice (paragraph highlight, 0.8–1.5×),
   Fast Read and speed check.

## Names

"AI Studio" → "Reading Companion" (nl Leesmaatje, fr Compagnon de lecture); "AI Matchmaker" → "BooksAtlas Matchmaker".
Inside both tools a short "AI-assisted" note stays (EU AI Act transparency: people must know they deal with AI).

## Footer

The admin entrance ("Single Manager Studio", padlock, PIN) is removed from the phone and desktop footers. Admins keep
the Administrator menu in the header and /admin.
