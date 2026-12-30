/**
 * What a complete eBook and print edition need. The intake form, the checklist page and the
 * preparation engine all read from here, so a requirement is added in one place.
 *
 * Print figures follow Amazon KDP's published specifications (inches). Lulu is close but uses its
 * own cover template; authors download it with the final page count.
 */

/**
 * The lowest price of a paid eBook and of a paid audiobook add-on, in euros incl. VAT (0 stays allowed: free).
 * BooksAtlas pays the payment fee out of its 19% commission, so the floor is set where 19% still covers the fee
 * of every payment method on a single-book order (owner decision 2026-12-05; worked out in payments/fees.ts).
 */
export const MIN_EBOOK_PRICE = 1.99;
export const MIN_AUDIO_PRICE = 2.49;

export type RequirementScope = 'ebook' | 'print' | 'amazon' | 'lulu';
export type RequirementGroup = 'Account' | 'Details' | 'Rights' | 'Cover' | 'File' | 'Interior' | 'Publishing';

export interface Requirement {
  id: string;
  scope: RequirementScope;
  group: RequirementGroup;
  label: string;
  detail: string;
  /** Intake field the author fills in; absent when the requirement concerns a file. */
  field?: keyof EbookIntake | keyof PrintIntake;
  /** True when BooksAtlas checks or fixes it automatically after upload. */
  automatic?: boolean;
}

export interface EbookIntake {
  title: string;
  subtitle?: string;
  author: string;
  language: string;
  description: string;
  categories: string[];
  keywords: string[];
  copyrightHolder: string;
  copyrightYear: number;
  ebookIsbn?: string;
  price: number;
  rightsConfirmed: boolean;
  aiContent: 'none' | 'assisted' | 'generated';
}

export interface PrintIntake {
  wantsPrint: boolean;
  binding?: 'paperback' | 'hardcover';
  trimSize?: TrimSizeId;
  paper?: PaperId;
  pageCount?: number;
  printIsbn?: string;
  backCoverBlurb?: string;
  authorBio?: string;
}

export type SubmissionIntake = EbookIntake & PrintIntake;

export const EBOOK_REQUIREMENTS: Requirement[] = [
  { id: 'title', scope: 'ebook', group: 'Details', field: 'title', label: 'Title (and subtitle)', detail: 'Exactly as printed on the cover and the title page.' },
  { id: 'author', scope: 'ebook', group: 'Details', field: 'author', label: 'Author name', detail: 'As it should appear in the store and on the cover.' },
  { id: 'language', scope: 'ebook', group: 'Details', field: 'language', label: 'Language', detail: 'The main language of the text.' },
  { id: 'description', scope: 'ebook', group: 'Details', field: 'description', label: 'Description', detail: '150 to 4,000 characters. Shown on the book page and sent to stores.' },
  { id: 'categories', scope: 'ebook', group: 'Details', field: 'categories', label: 'Categories', detail: 'One to three. The first is the main category.' },
  { id: 'keywords', scope: 'ebook', group: 'Details', field: 'keywords', label: 'Keywords', detail: 'Up to seven words or short phrases readers would search for.' },
  { id: 'price', scope: 'ebook', group: 'Details', field: 'price', label: 'eBook price', detail: '0 for a free book, otherwise at least €1.99. KDP pays 70% between $2.99 and $9.99.' },
  { id: 'copyright', scope: 'ebook', group: 'Rights', field: 'copyrightYear', label: 'Copyright holder and year', detail: 'Must match the copyright page inside the book. Stores reject a mismatch.', automatic: true },
  { id: 'ebook-isbn', scope: 'ebook', group: 'Rights', field: 'ebookIsbn', label: 'eBook ISBN (optional)', detail: 'Must be a valid ISBN and different from the paperback and hardcover ISBNs.', automatic: true },
  { id: 'rights', scope: 'ebook', group: 'Rights', field: 'rightsConfirmed', label: 'Publishing rights', detail: 'You own the rights to the text, images and fonts, or have permission.' },
  { id: 'ai-content', scope: 'ebook', group: 'Rights', field: 'aiContent', label: 'AI-generated content', detail: 'Stores ask whether text or images were AI-generated or AI-assisted.' },
  { id: 'cover-front-only', scope: 'ebook', group: 'Cover', label: 'Front cover only', detail: 'Portrait, no back cover, spine or barcode. A full print wrap is cropped to its front panel automatically.', automatic: true },
  { id: 'cover-size', scope: 'ebook', group: 'Cover', label: 'Cover size', detail: 'At least 1600 × 2560 pixels recommended (1:1.6). Below 1000 pixels tall is rejected.', automatic: true },
  { id: 'epub-file', scope: 'ebook', group: 'File', label: 'EPUB file', detail: 'Up to 150 MB. Upgraded to EPUB 3 and validated with EPUBCheck automatically.', automatic: true },
  { id: 'toc', scope: 'ebook', group: 'File', label: 'Table of contents', detail: 'Every chapter reachable from the contents. Built from the old table of contents if missing.', automatic: true },
  { id: 'fonts', scope: 'ebook', group: 'File', label: 'Fonts', detail: 'Fonts whose licence forbids embedding (for example Aptos, Calibri, Segoe UI) are removed automatically.', automatic: true },
  { id: 'no-barcode', scope: 'ebook', group: 'Interior', label: 'No print barcode inside', detail: 'A paperback barcode does not belong in the eBook.', automatic: true },
];

export const PRINT_REQUIREMENTS: Requirement[] = [
  { id: 'binding', scope: 'print', group: 'Details', field: 'binding', label: 'Binding', detail: 'Paperback, or hardcover (KDP 75–550 pages; Lulu up to 800).' },
  { id: 'trim', scope: 'print', group: 'Details', field: 'trimSize', label: 'Trim size', detail: '6 × 9 in suits most long books.' },
  { id: 'paper', scope: 'print', group: 'Details', field: 'paper', label: 'Paper and ink', detail: 'Cream for novels and memoirs, white for non-fiction and images, colour for full-colour books.' },
  { id: 'page-count', scope: 'print', group: 'Interior', field: 'pageCount', label: 'Page count after layout', detail: 'Counted at the trim size, not in Word at A4. Sets the spine width and the gutter.', automatic: true },
  { id: 'print-isbn', scope: 'print', group: 'Rights', field: 'printIsbn', label: 'Print ISBN', detail: 'One per format, different from the eBook ISBN. KDP and Lulu offer free ones tied to their platform.', automatic: true },
  { id: 'interior-pdf', scope: 'print', group: 'Interior', label: 'Interior PDF', detail: 'Pages at the trim size (plus 0.125 in bleed only if images reach the edge), every font embedded.', automatic: true },
  { id: 'margins', scope: 'print', group: 'Interior', label: 'Margins', detail: 'Gutter from the page count (see calculator); outside margins at least 0.25 in, 0.375 in with bleed.' },
  { id: 'wrap-cover', scope: 'print', group: 'Cover', label: 'Full-wrap cover PDF', detail: 'Back + spine + front in one PDF with 0.125 in bleed on every side, sized by the calculator.', automatic: true },
  { id: 'spine-text', scope: 'print', group: 'Cover', label: 'Spine text', detail: 'Only from 80 pages; keep 0.0625 in clear of each spine edge.' },
  { id: 'barcode-area', scope: 'print', group: 'Cover', label: 'Barcode area', detail: 'Leave 2 × 1.2 in clear on the back, lower right; KDP and Lulu print the barcode there.' },
  { id: 'back-blurb', scope: 'print', group: 'Cover', field: 'backCoverBlurb', label: 'Back-cover text', detail: 'A short pitch (up to about 150 words) for the back cover.' },
  { id: 'author-bio', scope: 'print', group: 'Cover', field: 'authorBio', label: 'Author bio', detail: 'Two to four sentences for the back cover and the book page.' },
];

// --- Print calculator -------------------------------------------------------------------

export const BLEED_IN = 0.125;
export const BARCODE_BOX_IN = { width: 2, height: 1.2 } as const;

/** Publishing the print edition on Amazon KDP (kdp.amazon.com) yourself, step by step. */
export const AMAZON_PRINT_REQUIREMENTS: Requirement[] = [
  { id: 'kdp-account', scope: 'amazon', group: 'Account', label: 'KDP account', detail: 'Sign in at kdp.amazon.com with an Amazon account, complete the tax interview and add the bank account for royalties.' },
  { id: 'kdp-formats', scope: 'amazon', group: 'Details', label: 'Paperback and hardcover', detail: 'Each is its own KDP edition with its own ISBN. Hardcovers take 75–550 pages.' },
  { id: 'kdp-trim', scope: 'amazon', group: 'Details', label: 'Trim size', detail: 'Choose it in KDP before uploading; the interior PDF and the cover must use the same size. 6 × 9 in is the most common.' },
  { id: 'kdp-ink', scope: 'amazon', group: 'Details', label: 'Ink and paper', detail: 'Black ink on cream (up to 776 pages) or white paper (up to 828), or standard or premium colour on white.' },
  { id: 'kdp-isbn', scope: 'amazon', group: 'Rights', label: 'ISBN', detail: 'Use the free KDP ISBN (imprint "Independently published") or your own. A free ISBN from Lulu or another service cannot be used on KDP.' },
  { id: 'kdp-interior', scope: 'amazon', group: 'Interior', label: 'Interior PDF', detail: 'One PDF at the trim size, every font embedded, images at 300 DPI. Add 0.125 in bleed on the top, bottom and outside edge only if images reach the edge.' },
  { id: 'kdp-margins', scope: 'amazon', group: 'Interior', label: 'Margins', detail: 'Inside margin by page count: 0.375 in up to 150 pages, 0.5 in to 300, 0.625 in to 500, 0.75 in to 700, 0.875 in above. Outside margins at least 0.25 in, 0.375 in with bleed.' },
  { id: 'kdp-cover', scope: 'amazon', group: 'Cover', label: 'Cover PDF', detail: 'One PDF with back, spine and front and 0.125 in bleed on every side. Size it with the calculator below or with the KDP cover template for your trim, paper and page count.' },
  { id: 'kdp-spine', scope: 'amazon', group: 'Cover', label: 'Spine text', detail: 'Only for books over 79 pages; keep it 0.0625 in clear of each spine edge.' },
  { id: 'kdp-barcode', scope: 'amazon', group: 'Cover', label: 'Barcode', detail: 'KDP prints the ISBN barcode for free. Keep 2 × 1.2 in clear on the back, lower right.' },
  { id: 'kdp-previewer', scope: 'amazon', group: 'Publishing', label: 'Print Previewer', detail: 'After uploading, KDP\'s previewer flags text outside the margins and low-resolution images. Fix everything it shows.' },
  { id: 'kdp-proof', scope: 'amazon', group: 'Publishing', label: 'Proof copy', detail: 'Order a printed proof from KDP to check colours, margins and the spine before you publish.' },
  { id: 'kdp-pricing', scope: 'amazon', group: 'Publishing', label: 'Price and royalties', detail: '50% of the list price below $9.99 or €9.99 (£7.99 in the UK) and 60% from there, minus the printing cost; 40% through Expanded Distribution. KDP shows the minimum price for your page count.' },
  { id: 'kdp-review', scope: 'amazon', group: 'Publishing', label: 'Review', detail: 'KDP reviews a new print book, usually within 72 hours, then it goes on sale on Amazon.' },
];

/**
 * Publishing the print edition on Lulu (lulu.com) yourself, step by step (owner decision 2026-11-24: hardcopies are
 * published by the author on Amazon KDP and Lulu; BooksAtlas helps with both). Written in our own words; Lulu's own
 * pages (HARDCOPY_HELP) have the current specifications.
 */
export const LULU_PRINT_REQUIREMENTS: Requirement[] = [
  { id: 'lulu-account', scope: 'lulu', group: 'Account', label: 'Lulu account', detail: 'Create a free account at lulu.com and add how you want to be paid (PayPal or bank) under your account settings.' },
  { id: 'lulu-format', scope: 'lulu', group: 'Details', label: 'Size, binding and paper', detail: 'Choose the book size, binding (paperback, hardcover with printed cover or with dust jacket, coil or saddle stitch), interior colour and paper. Lulu shows the page range each binding allows.' },
  { id: 'lulu-isbn', scope: 'lulu', group: 'Rights', label: 'ISBN', detail: 'Use your own ISBN or Lulu\'s free one. A free ISBN from Lulu only works for the Lulu edition; a free KDP ISBN cannot be used on Lulu.' },
  { id: 'lulu-interior', scope: 'lulu', group: 'Interior', label: 'Interior PDF', detail: 'One PDF with every page (copyright and blank pages included), at the chosen size, fonts embedded, images at 300 PPI. Add 0.125 in bleed on every side only if images reach the edge.' },
  { id: 'lulu-templates', scope: 'lulu', group: 'Interior', label: 'Page templates', detail: 'Lulu offers a free design bundle for each book size, with page and cover templates for Word, InDesign and Photoshop and its Book Creation Guide.' },
  { id: 'lulu-cover', scope: 'lulu', group: 'Cover', label: 'Cover PDF', detail: 'One spread with back, spine and front. Upload the interior first: Lulu then makes a cover template with the exact spine width for your page count, or you can use its built-in cover designer.' },
  { id: 'lulu-cover-images', scope: 'lulu', group: 'Cover', label: 'Cover images', detail: 'Between 300 and 600 PPI; keep text well inside the trim lines and leave room for the barcode on the back.' },
  { id: 'lulu-preview', scope: 'lulu', group: 'Publishing', label: 'File check and preview', detail: 'Lulu checks the files on upload and shows a preview. Fix every warning before you continue.' },
  { id: 'lulu-proof', scope: 'lulu', group: 'Publishing', label: 'Proof copy', detail: 'Order one printed copy for yourself to check colours, margins and the spine before the book goes on sale.' },
  { id: 'lulu-pricing', scope: 'lulu', group: 'Publishing', label: 'Price and earnings', detail: 'You set the price; Lulu shows the printing cost and what you earn per copy in its own bookstore and through retailers (retailers keep a discount, so you earn less there).' },
  { id: 'lulu-distribution', scope: 'lulu', group: 'Publishing', label: 'Where it sells', detail: 'Sell in the Lulu Bookstore, from your own website, or through Lulu\'s global distribution to retailers. If the same book is already on Amazon through KDP, leave Amazon out of Lulu\'s distribution so Amazon does not list two editions.' },
  { id: 'lulu-link', scope: 'lulu', group: 'Publishing', label: 'Link it on BooksAtlas', detail: 'Once it is on sale, paste the Lulu page under your book on BooksAtlas; readers then see "Print edition on Lulu" on your book page.' },
];

/** The official help pages for printing on Amazon KDP and Lulu, shown next to the step-by-step guides. */
export const HARDCOPY_HELP: { store: 'amazon' | 'lulu'; label: string; href: string }[] = [
  { store: 'amazon', label: 'KDP: paperback submission guidelines', href: 'https://kdp.amazon.com/en_US/help/topic/G201857950' },
  { store: 'amazon', label: 'KDP: print options (trim size, ink and paper)', href: 'https://kdp.amazon.com/en_US/help/topic/G201834180' },
  { store: 'amazon', label: 'KDP: creating a paperback cover', href: 'https://kdp.amazon.com/help?topicId=G201953020' },
  { store: 'amazon', label: 'KDP: cover calculator and templates', href: 'https://kdp.amazon.com/cover-calculator' },
  { store: 'amazon', label: 'KDP: printing costs', href: 'https://kdp.amazon.com/en_US/help/topic/G201834340' },
  { store: 'lulu', label: 'Lulu: Book Creation Guide (PDF)', href: 'https://assets.lulu.com/media/guides/en/lulu-book-creation-guide.pdf' },
  { store: 'lulu', label: 'Lulu: book sizes and design templates', href: 'https://www.lulu.com/products' },
  { store: 'lulu', label: 'Lulu: uploading your cover', href: 'https://help.lulu.com/en/support/solutions/articles/64000282777-upload-your-cover-file' },
  { store: 'lulu', label: 'Lulu: hardcover casewrap covers', href: 'https://help.lulu.com/en/support/solutions/articles/64000308572-creating-your-hardcover-casewrap-cover' },
  { store: 'lulu', label: 'Lulu: publishing for global distribution', href: 'https://help.lulu.com/en/support/solutions/articles/64000255597-publishing-a-print-book-for-global-distribution' },
  { store: 'lulu', label: 'Lulu: pricing calculator', href: 'https://www.lulu.com/pricing' },
];

export const TRIM_SIZES = [
  { id: '5x8', label: '5 × 8 in (127 × 203 mm)', width: 5, height: 8 },
  { id: '5.5x8.5', label: '5.5 × 8.5 in (140 × 216 mm)', width: 5.5, height: 8.5 },
  { id: '6x9', label: '6 × 9 in (152 × 229 mm)', width: 6, height: 9 },
  { id: '7x10', label: '7 × 10 in (178 × 254 mm)', width: 7, height: 10 },
  { id: '8.5x11', label: '8.5 × 11 in (216 × 279 mm)', width: 8.5, height: 11 },
] as const;
export type TrimSizeId = typeof TRIM_SIZES[number]['id'];

/** Spine inches per page (KDP). */
export const PAPERS = [
  { id: 'white', label: 'White paper, black ink', perPage: 0.002252, kdpMax: 828 },
  { id: 'cream', label: 'Cream paper, black ink', perPage: 0.0025, kdpMax: 776 },
  { id: 'color', label: 'White paper, premium colour', perPage: 0.002347, kdpMax: 828 },
] as const;
export type PaperId = typeof PAPERS[number]['id'];

export const PAGE_LIMITS = {
  kdpPaperbackMin: 24,
  kdpHardcover: { min: 75, max: 550 },
  luluMax: 800,
} as const;

/** KDP minimum inside margin by page count. */
export function gutterInches(pages: number) {
  if (pages <= 150) return 0.375;
  if (pages <= 300) return 0.5;
  if (pages <= 500) return 0.625;
  if (pages <= 700) return 0.75;
  return 0.875;
}

const round = (n: number, places = 3) => Math.round(n * 10 ** places) / 10 ** places;
export const inchesToMm = (n: number) => round(n * 25.4, 1);

export interface PrintCoverSpec {
  spineIn: number;
  widthIn: number;
  heightIn: number;
  widthPx: number;
  heightPx: number;
  spineTextAllowed: boolean;
  gutterIn: number;
  /** Panels measured from the left edge of the full wrap, bleed included. */
  backPanel: { x: number; width: number };
  spinePanel: { x: number; width: number };
  frontPanel: { x: number; width: number };
  barcode: { x: number; y: number; width: number; height: number };
  problems: string[];
}

/** Full-wrap paperback cover dimensions for a trim, paper and final page count. */
export function printCoverSpec(trimId: TrimSizeId, paperId: PaperId, pages: number, binding: 'paperback' | 'hardcover' = 'paperback'): PrintCoverSpec {
  const trim = TRIM_SIZES.find((t) => t.id === trimId);
  const paper = PAPERS.find((p) => p.id === paperId);
  if (!trim || !paper) throw new Error('Unknown trim size or paper.');
  const problems: string[] = [];
  if (!Number.isInteger(pages) || pages < PAGE_LIMITS.kdpPaperbackMin) problems.push(`Page count must be a whole number of at least ${PAGE_LIMITS.kdpPaperbackMin}.`);
  if (pages > paper.kdpMax) problems.push(`KDP prints at most ${paper.kdpMax} pages on ${paper.label.toLowerCase()}.`);
  if (pages > PAGE_LIMITS.luluMax) problems.push(`Lulu prints at most ${PAGE_LIMITS.luluMax} pages.`);
  if (binding === 'hardcover' && (pages < PAGE_LIMITS.kdpHardcover.min || pages > PAGE_LIMITS.kdpHardcover.max)) {
    problems.push(`KDP hardcovers take ${PAGE_LIMITS.kdpHardcover.min}–${PAGE_LIMITS.kdpHardcover.max} pages; use Lulu for this hardcover.`);
  }
  if (binding === 'hardcover') problems.push('Hardcover wraps add board and hinge allowances; download the exact template from KDP or Lulu.');
  const spineIn = round(pages * paper.perPage, 4);
  const widthIn = round(BLEED_IN * 2 + trim.width * 2 + spineIn, 4);
  const heightIn = round(BLEED_IN * 2 + trim.height, 4);
  const back = { x: 0, width: round(BLEED_IN + trim.width, 4) };
  const spine = { x: back.width, width: spineIn };
  const front = { x: round(back.width + spineIn, 4), width: round(trim.width + BLEED_IN, 4) };
  return {
    spineIn, widthIn, heightIn,
    widthPx: Math.round(widthIn * 300), heightPx: Math.round(heightIn * 300),
    spineTextAllowed: pages >= 80,
    gutterIn: gutterInches(pages),
    backPanel: back, spinePanel: spine, frontPanel: front,
    // Lower right of the back panel, 0.25 in inside the trim edges; `y` is measured from the bottom edge.
    barcode: {
      x: round(back.width - 0.25 - BARCODE_BOX_IN.width, 4), y: round(BLEED_IN + 0.25, 4),
      width: BARCODE_BOX_IN.width, height: BARCODE_BOX_IN.height,
    },
    problems,
  };
}

// --- ISBN ---------------------------------------------------------------------------------

export function normaliseIsbn(value: string) {
  return value.replace(/^urn:isbn:/i, '').replace(/[\s-]/g, '').toUpperCase();
}

/** Amazon storefronts and short links an author may point to for the printed book. */
const AMAZON_HOSTS = /^(?:www\.|smile\.)?amazon\.(?:com|ca|com\.mx|com\.br|co\.uk|de|fr|it|es|nl|se|pl|com\.be|com\.tr|ae|sa|eg|in|co\.jp|sg|com\.au)$|^amzn\.(?:to|eu)$|^a\.co$/;
const LULU_HOSTS = /^(?:www\.)?lulu\.com$/;

/**
 * A hardcopy link as stored: https, on an Amazon or Lulu host, without tracking fragments.
 * Returns null for an empty value and throws for anything else.
 */
export function normalisePrintLink(store: 'amazon' | 'lulu', value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  let url: URL;
  try { url = new URL(text); } catch { throw new Error(`Enter the full ${store === 'amazon' ? 'Amazon' : 'Lulu'} address, starting with https://`); }
  const hostOk = (store === 'amazon' ? AMAZON_HOSTS : LULU_HOSTS).test(url.hostname.toLowerCase());
  if (url.protocol !== 'https:' || !hostOk || url.username || url.password || text.length > 500) {
    throw new Error(store === 'amazon' ? 'Use the book\'s page on an Amazon store (for example amazon.com or amazon.nl).' : 'Use the book\'s page on lulu.com.');
  }
  url.hash = '';
  return url.toString();
}

export function isValidIsbn(value: string) {
  const isbn = normaliseIsbn(value);
  if (/^\d{13}$/.test(isbn)) {
    const sum = [...isbn].reduce((acc, d, i) => acc + Number(d) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }
  if (/^\d{9}[\dX]$/.test(isbn)) {
    const sum = [...isbn].reduce((acc, d, i) => acc + (d === 'X' ? 10 : Number(d)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  return false;
}

// --- Intake validation ----------------------------------------------------------------------

export const LANGUAGES = ['English', 'Dutch', 'French', 'German', 'Spanish', 'Portuguese', 'Swahili', 'Yoruba', 'Igbo', 'Hausa', 'Zulu', 'Amharic', 'Arabic'] as const;

export interface BookPageText { cover: string; coverOf: (title: string) => string; contents: string; copyright: string; rights: string }
/**
 * The pages we add are written in the book's language (not the screen's): a French book gets a French
 * copyright page and « Sommaire ». Languages without their own wording here get the English.
 */
const BOOK_PAGE_TEXT: Record<string, BookPageText> = {
  en: {
    cover: 'Cover', coverOf: (t) => `Cover of ${t}`, contents: 'Contents', copyright: 'Copyright',
    rights: 'All rights reserved. No part of this publication may be reproduced, distributed or transmitted in any form or by any means without the prior written permission of the copyright holder, except for brief quotations in reviews.',
  },
  nl: {
    cover: 'Omslag', coverOf: (t) => `Omslag van ${t}`, contents: 'Inhoud', copyright: 'Colofon',
    rights: 'Alle rechten voorbehouden. Niets uit deze uitgave mag worden verveelvoudigd, opgeslagen in een geautomatiseerd gegevensbestand of openbaar gemaakt, in enige vorm of op enige wijze, zonder voorafgaande schriftelijke toestemming van de rechthebbende, met uitzondering van korte citaten in recensies.',
  },
  fr: {
    cover: 'Couverture', coverOf: (t) => `Couverture de ${t}`, contents: 'Sommaire', copyright: 'Mentions légales',
    rights: 'Tous droits réservés. Aucune partie de cette publication ne peut être reproduite, diffusée ou transmise, sous quelque forme et par quelque moyen que ce soit, sans l’autorisation écrite préalable du titulaire des droits, à l’exception de brèves citations dans le cadre d’une critique.',
  },
};
/** The words for pages added inside a book, by language code (en, nl, fr…); English when there are none. */
export const bookPageText = (code: string): BookPageText => BOOK_PAGE_TEXT[code] ?? BOOK_PAGE_TEXT.en!;

const currentYear = () => new Date().getUTCFullYear();

/** Returns a message per problem, keyed by field; an empty object means the intake is complete. */
export function validateIntake(intake: Partial<SubmissionIntake>): Record<string, string> {
  const errors: Record<string, string> = {};
  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  if (!text(intake.title) || text(intake.title).length > 200) errors.title = 'Enter the title (up to 200 characters).';
  if (text(intake.subtitle).length > 200) errors.subtitle = 'Keep the subtitle under 200 characters.';
  if (!text(intake.author) || text(intake.author).length > 120) errors.author = 'Enter the author name.';
  if (!text(intake.language)) errors.language = 'Choose the language.';
  const description = text(intake.description);
  if (description.length < 150 || description.length > 4000) errors.description = 'The description needs 150 to 4,000 characters.';
  const categories = Array.isArray(intake.categories) ? intake.categories.map(text).filter(Boolean) : [];
  if (categories.length < 1 || categories.length > 3 || categories.some((c) => c.length > 100)) errors.categories = 'Choose one to three categories.';
  const keywords = Array.isArray(intake.keywords) ? intake.keywords.map(text).filter(Boolean) : [];
  if (keywords.length > 7 || keywords.some((k) => k.length > 50)) errors.keywords = 'Use up to seven keywords of 50 characters or fewer.';
  if (!text(intake.copyrightHolder)) errors.copyrightHolder = 'Enter the copyright holder.';
  const year = Number(intake.copyrightYear);
  if (!Number.isInteger(year) || year < 1900 || year > currentYear() + 1) errors.copyrightYear = 'Enter the copyright year shown on the copyright page.';
  const price = Number(intake.price);
  if (!Number.isFinite(price) || price < 0 || price > 500 || (price > 0 && price < MIN_EBOOK_PRICE)) errors.price = 'Enter 0 for a free book, or a price from €1.99 to €500.';
  if (intake.rightsConfirmed !== true) errors.rightsConfirmed = 'Confirm that you hold the publishing rights.';
  if (!['none', 'assisted', 'generated'].includes(String(intake.aiContent))) errors.aiContent = 'Say whether the book contains AI-generated content.';
  if (text(intake.ebookIsbn) && !isValidIsbn(text(intake.ebookIsbn))) errors.ebookIsbn = 'This ISBN is not valid; check the digits.';
  if (intake.wantsPrint) {
    if (!['paperback', 'hardcover'].includes(String(intake.binding))) errors.binding = 'Choose paperback or hardcover.';
    if (!TRIM_SIZES.some((t) => t.id === intake.trimSize)) errors.trimSize = 'Choose a trim size.';
    if (!PAPERS.some((p) => p.id === intake.paper)) errors.paper = 'Choose the paper.';
    const pages = Number(intake.pageCount);
    if (!Number.isInteger(pages) || pages < PAGE_LIMITS.kdpPaperbackMin || pages > PAGE_LIMITS.luluMax) errors.pageCount = `Enter the page count after layout (${PAGE_LIMITS.kdpPaperbackMin}–${PAGE_LIMITS.luluMax}).`;
    if (text(intake.printIsbn) && !isValidIsbn(text(intake.printIsbn))) errors.printIsbn = 'This ISBN is not valid; check the digits.';
    if (text(intake.printIsbn) && text(intake.ebookIsbn) && normaliseIsbn(text(intake.printIsbn)) === normaliseIsbn(text(intake.ebookIsbn))) {
      errors.printIsbn = 'The print edition needs its own ISBN, different from the eBook.';
    }
    if (text(intake.backCoverBlurb).length > 1500) errors.backCoverBlurb = 'Keep the back-cover text under 1,500 characters.';
    if (text(intake.authorBio).length > 1200) errors.authorBio = 'Keep the author bio under 1,200 characters.';
  }
  return errors;
}
