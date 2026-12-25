import { tk } from '../../i18n/core';

/**
 * Publishing guide templates (owner request 2026-12-08): step-by-step checklists an author chooses on the publish
 * page, from manuscript to eBook, print book and audiobook. The texts are translation keys (tk), shown with t().
 * Prices that change (narration) are not repeated here: the guide points to the panel that shows them.
 */
export interface GuideStep { id: string; title: string; items: string[] }
export interface Guide { id: string; title: string; summary: string; steps: GuideStep[] }

const rights = (spoken: boolean): GuideStep => ({
  id: 'rights',
  title: tk('Make sure you own the text'),
  items: [
    spoken
      ? tk('Publish only your own words: your own channel, podcast or talks. Someone else\'s transcripts cannot be published, even edited.')
      : tk('Publish only text you wrote, or text you have written permission to publish.'),
    ...(spoken ? [tk('Keep proof that the text is yours, such as a link to your channel or website that mentions the book. Amazon KDP asks for it when the text is already online.')] : []),
    tk('Check quotations from other books. Old texts are free to quote; modern translations, including many Bible translations, need a credit line on your copyright page.'),
    tk('Name the editions you quote from in a notes or sources section.'),
  ],
});

const wordFile = (spoken: boolean): GuideStep => ({
  id: 'word',
  title: tk('Prepare the Word file'),
  items: [
    tk('Give every chapter title the Heading 1 style: BooksAtlas builds the clickable table of contents from it.'),
    tk('Add a title page and a copyright page. The copyright year must match the year you enter when you publish.'),
    spoken ? tk('Put your channel and website once, on an About the Author page.') : tk('End with an About the Author page that tells readers where to find you.'),
  ],
});

const publish: GuideStep = {
  id: 'publish',
  title: tk('Publish the eBook on BooksAtlas'),
  items: [
    tk('Choose New eBook and upload your Word file. BooksAtlas fills in the title, author, description, categories and keywords: check each one.'),
    tk('Add a subtitle that names your topics: it helps readers find the book in searches.'),
    tk('Choose your formats: the eBook, plus a paperback or hardcover if you want print.'),
    tk('Declare honestly whether AI helped write or edit the book, and tick the rights box.'),
    tk('Set your price. You keep 81% of the price excluding VAT, with no monthly fee.'),
    tk('Fix what the Launch Score and the readiness report point out, then publish.'),
    tk('Download the EPUB and read it once on your phone before you announce the book.'),
  ],
};

const print: GuideStep = {
  id: 'print',
  title: tk('Print on Amazon KDP or Lulu'),
  items: [
    tk('Download the print interior and the full-wrap cover that BooksAtlas sizes for KDP and Lulu.'),
    tk('Each format needs its own ISBN. KDP and Lulu give one free, but they are then named as the publisher and the ISBN cannot move to another printer.'),
    tk('For your own name or imprint as publisher, buy ISBNs (from ISBN Nederland in the Netherlands, from Bowker in the United States) and enter them under Print ISBN.'),
    tk('Order a proof copy before you make the print book public.'),
  ],
};

const audio: GuideStep = {
  id: 'audio',
  title: tk('Add the audiobook'),
  items: [
    tk('Once the eBook is live, open the narration panel, listen to a sample voice and order. The panel shows the price for your book\'s length.'),
    tk('An administrator approves the order, usually within 2 working days, and the audiobook goes live on your book page.'),
    tk('The narration uses a digital voice. Check the rules of other audiobook stores before you offer it there.'),
  ],
};

export const GUIDES: Guide[] = [
  {
    id: 'spoken',
    title: tk('From videos, podcasts or talks to a book'),
    summary: tk('For authors whose book starts as transcripts or scripts of their own channel, podcast or talks.'),
    steps: [
      rights(true),
      {
        id: 'edit',
        title: tk('Turn the transcripts into a book'),
        items: [
          tk('Remove everything that belongs to the video: greetings, "like and subscribe", sponsor and donation links, "in my last video" and sound cues such as [Music].'),
          tk('Correct the names and terms the transcription software misheard: check the spelling of every proper name.'),
          tk('Add punctuation and paragraphs where the captions have none.'),
          tk('Merge chapters that explain the same idea: explain it once in full and refer back to it later.'),
          tk('Group the chapters into parts, and write a short introduction and conclusion.'),
          tk('Check dates, names and quotations, and write "is said to" where you cannot find a source.'),
        ],
      },
      wordFile(true),
      publish,
      print,
      audio,
      {
        id: 'launch',
        title: tk('Launch'),
        items: [
          tk('Tell your audience first: pin a comment under each video that became a chapter, with a link to the book.'),
          tk('Announce the book in a video or episode of its own.'),
          tk('Offer your most popular chapter as a free sample.'),
        ],
      },
    ],
  },
  {
    id: 'manuscript',
    title: tk('A finished manuscript'),
    summary: tk('For authors with a written Word or PDF manuscript.'),
    steps: [
      rights(false),
      wordFile(false),
      publish,
      print,
      audio,
      {
        id: 'launch',
        title: tk('Launch'),
        items: [
          tk('Tell your readers by e-mail and on social media, with a link to your book page.'),
          tk('Offer your strongest chapter as a free sample.'),
        ],
      },
    ],
  },
];

/** Every item of a guide, with a stable id for the author's ticks. */
export const itemsOf = (g: Guide) => g.steps.flatMap((s) => s.items.map((_, i) => `${s.id}.${i}`));
