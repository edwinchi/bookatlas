/**
 * Speakable text (owner's audiobook rules, docs/audiobook-manuscript-rules.md, 2026-12-22): what a voice may read.
 * Used for the studio narration (api-server narration/plan.ts) and the device voice in the reader, so both follow the
 * same rules: only words meant to be spoken, plus the punctuation that guides natural narration.
 *
 * Deterministic on purpose: it never rewrites the author's sentences. It removes formatting, symbols, markers and
 * production instructions, and writes signs and abbreviations as words in the book's language (English, Dutch,
 * French; other languages get the removals only, since their voices read those signs natively). Left as written,
 * because changing them would change the author's text: exclamation marks, dashes, semicolons, colons, ellipses and
 * plain numbers and years (the voices read numbers naturally in context).
 */

export type SpeakableLanguage = 'en' | 'nl' | 'fr' | null;

/** "English", "en", "en-GB", "Nederlands" → the language whose spoken words are used; null for any other. */
export function speakableLanguage(language: string | null | undefined): SpeakableLanguage {
  const l = (language ?? '').trim().toLowerCase();
  if (/^(en|english|engels|anglais)\b/.test(l)) return 'en';
  if (/^(nl|dutch|nederlands|néerlandais)\b/.test(l)) return 'nl';
  if (/^(fr|french|français|francais|frans)\b/.test(l)) return 'fr';
  return null;
}

type Words = { and: string; percent: string; plus: string; equals: string; to: string; currency: Record<string, [string, string]>; abbreviations: [RegExp, string][]; bce: string; ce: string; am: string; pm: string; units: Record<string, string> };
const WORDS: Record<'en' | 'nl' | 'fr', Words> = {
  en: {
    and: 'and', percent: 'percent', plus: 'plus', equals: 'equals', to: 'to',
    currency: { '$': ['dollar', 'dollars'], '€': ['euro', 'euros'], '£': ['pound', 'pounds'], '₦': ['naira', 'naira'], 'FCFA': ['CFA franc', 'CFA francs'], 'XAF': ['CFA franc', 'CFA francs'] },
    abbreviations: [[/\bDr\.(?=\s+[A-Z])/g, 'Doctor'], [/\bProf\.(?=\s+[A-Z])/g, 'Professor'], [/\be\.g\.,?/gi, 'for example,'], [/\bi\.e\.,?/gi, 'that is,'], [/\bvs\.?(?=\s)/g, 'versus'], [/\betc\./g, 'and so on.'], [/\bapprox\./gi, 'approximately']],
    bce: 'before the Common Era', ce: 'Common Era', am: 'in the morning', pm: 'in the afternoon',
    units: { km: 'kilometres', kg: 'kilograms', cm: 'centimetres', mm: 'millimetres', m: 'metres', g: 'grams', l: 'litres', ml: 'millilitres' },
  },
  nl: {
    and: 'en', percent: 'procent', plus: 'plus', equals: 'is gelijk aan', to: 'tot',
    currency: { '$': ['dollar', 'dollar'], '€': ['euro', 'euro'], '£': ['pond', 'pond'], '₦': ['naira', 'naira'], 'FCFA': ['CFA-frank', 'CFA-frank'], 'XAF': ['CFA-frank', 'CFA-frank'] },
    abbreviations: [[/\bdr\.(?=\s+[A-Z])/g, 'dokter'], [/\bprof\.(?=\s+[A-Z])/gi, 'professor'], [/\bbijv\./gi, 'bijvoorbeeld'], [/\bd\.w\.z\./gi, 'dat wil zeggen'], [/\benz\./gi, 'enzovoort.'], [/\bo\.a\./gi, 'onder andere']],
    bce: 'voor Christus', ce: 'na Christus', am: "'s ochtends", pm: "'s middags",
    units: { km: 'kilometer', kg: 'kilo', cm: 'centimeter', mm: 'millimeter', m: 'meter', g: 'gram', l: 'liter', ml: 'milliliter' },
  },
  fr: {
    and: 'et', percent: 'pour cent', plus: 'plus', equals: 'égale', to: 'à',
    currency: { '$': ['dollar', 'dollars'], '€': ['euro', 'euros'], '£': ['livre', 'livres'], '₦': ['naira', 'naira'], 'FCFA': ['franc CFA', 'francs CFA'], 'XAF': ['franc CFA', 'francs CFA'] },
    abbreviations: [[/\bM\.(?=\s+[A-Z])/g, 'Monsieur'], [/\bMme(?=\s+[A-Z])/g, 'Madame'], [/\bDr(?=\s+[A-Z])/g, 'Docteur'], [/\bp\.\s?ex\./gi, 'par exemple'], [/\bc\.-à-d\./gi, "c'est-à-dire"], [/\betc\./g, 'et cetera.']],
    bce: 'avant notre ère', ce: 'de notre ère', am: 'du matin', pm: "de l'après-midi",
    units: { km: 'kilomètres', kg: 'kilos', cm: 'centimètres', mm: 'millimètres', m: 'mètres', g: 'grammes', l: 'litres', ml: 'millilitres' },
  },
};

/** Lines that are production instructions, never part of the book (the whole line, not words inside a sentence). */
const PRODUCTION_LINE = new RegExp(
  '^\\s*[\\[(]?\\s*(start narration here|end of (section|chapter)|insert pause|pause( for [a-z0-9 ]+ seconds?)?|background music( begins| ends)?|'
  + 'sound effect|narrator(\'s)? note|read slowly|emphasi[sz]e this( sentence)?|continue reading|page break|see (the )?illustration( below| above)?|'
  + 'refer to the (table|figure|chart) (above|below)|click here|see (the )?appendix|image description pending|image placeholder|'
  + '\\[?(illustration|image|figure|photo)(:[^\\]]*)?\\]?)\\s*[\\])]?[.:!]?\\s*$', 'i');

const URL = /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/gi;
const EMAIL = /\b[\w.+-]+@[\w-]+\.[\w.-]+\b/g;

/** One paragraph (or title) as a voice should read it. Returns '' when nothing in it is meant to be spoken. */
export function speakable(text: string, language: SpeakableLanguage = null): string {
  let t = text;
  if (PRODUCTION_LINE.test(t)) return '';
  // Markup and formatting: HTML/XML tags, Markdown headings, emphasis, list markers, decorative separators.
  t = t.replace(/<\/?[a-z][^>]*>/gi, ' ');
  t = t.replace(/^\s{0,3}#{1,6}\s+/, '');
  t = t.replace(/(\*{1,3}|_{1,3}|~~)(\S(?:[^*_~]*?\S)?)\1/g, '$2');
  t = t.replace(/^\s*(?:[-*+•▪◦‣●○■□➤►▶✓✔✗✘☐☑★☆]|\d+[.)])\s+/, '');
  if (/^\s*([-*_=~#•·★☆]\s*){3,}$/.test(t)) return '';
  // Footnote and citation markers, page numbers, bracketed editorial notes.
  t = t.replace(/\[\s*(?:\d+|[ivxlc]+|[a-z]|\*+|†|‡|note|sic|citation needed|pg\.?\s*\d+|page\s*\d+)\s*\]/gi, '');
  t = t.replace(/([a-z.,;:!?”’"')])\s?[¹²³⁴⁵⁶⁷⁸⁹⁰]+/gi, '$1').replace(/[†‡]/g, '');
  t = t.replace(/^\s*(?:page|p\.)\s*\d+\s*$/i, '');
  // Links: an address is not read out.
  t = t.replace(URL, '').replace(EMAIL, '');
  const w = language ? WORDS[language] : null;
  if (w) {
    // Currency amounts: "$5" → "5 dollars", "5,000 FCFA" → "5,000 CFA francs".
    t = t.replace(/([$€£₦])\s?(\d[\d,.\s]*\d|\d)(?![\d])/g, (_m, sign: string, n: string) => `${n.trim()} ${Number(n.replace(/[,\s]/g, '')) === 1 ? w.currency[sign]![0] : w.currency[sign]![1]}`);
    t = t.replace(/(\d[\d,.\s]*\d|\d)\s?(FCFA|XAF)\b/g, (_m, n: string, code: string) => `${n.trim()} ${w.currency[code]![1]}`);
    t = t.replace(/(\d)\s?%/g, `$1 ${w.percent}`);
    t = t.replace(/(\d+)\s?(?:BCE|B\.C\.E\.|BC|B\.C\.)(?=[\s.,;:)]|$)/g, `$1 ${w.bce}`);
    t = t.replace(/(\d+)\s?(?:CE|C\.E\.|AD|A\.D\.)(?=[\s.,;:)]|$)/g, `$1 ${w.ce}`);
    t = t.replace(/\b(\d{1,2}(?::\d{2})?)\s?([AaPp])\.?[Mm]\.?(?=[\s.,;:)]|$)/g, (_m, time: string, ap: string) => `${time} ${ap.toLowerCase() === 'a' ? w.am : w.pm}`);
    t = t.replace(/(\d)\s?(km|kg|cm|mm|ml|m|g|l)\b(?!\w)/g, (_m, n: string, unit: string) => `${n} ${w.units[unit]}`);
    for (const [re, word] of w.abbreviations) t = t.replace(re, word);
    t = t.replace(/\s&\s/g, ` ${w.and} `).replace(/(\d)\s?\+\s?(\d)/g, `$1 ${w.plus} $2`).replace(/(\S)\s?=\s?(\S)/g, `$1 ${w.equals} $2`);
    t = t.replace(/(\d)\s?[–-]\s?(\d)/g, `$1 ${w.to} $2`);
  }
  // Symbols a voice could read aloud: arrows, checkmarks, stars, legal marks, bullets, stray Markdown and markup.
  t = t.replace(/[→←↑↓⇒⇐↔➔➜➤►▶◀✓✔✗✘☐☑★☆•▪◦‣●○■□©®™]/g, ' ');
  t = t.replace(/[*#~^|{}\\_<>]+/g, ' ');
  // A slash between words reads as "or" in prose ("he/she"; "and/or" as "and or"); between digits (dates, fractions)
  // it stays. No look-behind: older iPhones (Safari before 16.4) cannot parse it, and the reader uses this too.
  if (language === 'en') t = t.replace(/\band\s?\/\s?or\b/gi, 'and or');
  t = t.replace(/([A-Za-zÀ-ÿ])\s?\/\s?(?=[A-Za-zÀ-ÿ])/g, w ? `$1 ${language === 'en' ? 'or' : language === 'nl' ? 'of' : 'ou'} ` : '$1 ');
  t = t.replace(/(\d?)\/(\d?)/g, (m, a: string, b: string) => (a && b ? m : `${a} ${b}`));
  // Brackets left around ordinary words read naturally as a comma-separated aside.
  t = t.replace(/\s*\[\s*([^\]]*?)\s*\]\s*/g, (_m, inner: string) => (inner ? `, ${inner}, ` : ' '));
  t = t.replace(/\(\s*\)/g, '');
  // Tidy the spaces and punctuation the removals left behind.
  t = t.replace(/\s+([,.;:!?])/g, '$1').replace(/([,;:])\1+/g, '$1').replace(/,\s*([.!?])/g, '$1').replace(/^\s*[,;:]\s*/, '');
  return t.replace(/\s{2,}/g, ' ').trim();
}
