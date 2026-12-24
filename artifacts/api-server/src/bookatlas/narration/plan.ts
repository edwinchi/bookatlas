/**
 * Natural audiobook narration (TASK-0008): price, cost estimate and the segment plan. Pure, so it is tested.
 * A segment is whole paragraphs from one chapter, about 1,200 characters (about 80 seconds of audio), so each
 * narration step fits a 60-second serverless request and the reader knows which paragraph is being heard.
 */

import { speakable, type SpeakableLanguage } from '@workspace/bookatlas-catalog/speakable';

export const NARRATION_VOICES = ['Sulafat', 'Charon'] as const;
export type NarrationVoice = typeof NARRATION_VOICES[number];
export const VOICE_LABELS: Record<NarrationVoice, string> = { Sulafat: 'Sulafat: warm, female', Charon: 'Charon: informative, male' };

/**
 * Owner decision 2026-12-24 (done-for-you service, replaces N4): Standard €49 incl. VAT up to 60,000 narrated words,
 * €99 up to 150,000, then €5 per extra 10,000. Complete (character voices and the MP3 chapter files) costs €40 more.
 */
export const BASE_PRICE_CENTS = 4900;
export const BASE_WORDS = 60_000;
export const LONG_PRICE_CENTS = 9900;
export const LONG_WORDS = 150_000;
export const EXTRA_PRICE_CENTS = 500;
export const EXTRA_WORDS = 10_000;
export const COMPLETE_EXTRA_CENTS = 4000;
export const SERVICE_VAT_BP = 2100;

export const SEGMENT_CHARS = 1_200;
const WORDS_PER_SECOND = 2.5; // about 150 words a minute
const AUDIO_TOKENS_PER_SECOND = 25;
const OUTPUT_MICROS_PER_MILLION = 18_000_000;
const INPUT_MICROS_PER_MILLION = 1_000_000;

export interface Chapter { title: string; content: string[] }
export interface Segment { chapter: number; from: number; to: number; chars: number }

export const plainText = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
/**
 * Owner decision N6: code examples and tables are not read aloud. A code listing (symbol-dense text) and a run
 * of table cells (several very short lines without sentence punctuation) become one short spoken cue.
 */
export const CODE_CUE = 'A code example follows in the book.';
export const TABLE_CUE = 'A table follows in the book.';
export function isCodeLike(text: string) {
  if (text.length < 30) return false;
  const symbols = (text.match(/[{}()[\];=<>$#*\\|/+-]/g) ?? []).length / text.length;
  const keywords = /\b(function|const|let|var|return|import|export|class|def|public|private|static|void|SELECT|INSERT|printf|console\.log)\b|=>|::|\+\+|&&|\|\||<\/?[a-z]+>/;
  return symbols > 0.08 && (keywords.test(text) || /\n\s{2,}\S/.test(text) || /;\s*$/m.test(text));
}
const cellLike = (text: string) => text.length > 0 && text.length <= 30 && !/[.!?…:]["”’)]?$/.test(text);

/**
 * Each paragraph as it is spoken: its text, a cue (first paragraph of a code or table run), or nothing. The text
 * follows the owner's audiobook rules (docs/audiobook-manuscript-rules.md): no formatting, symbols, markers, links or
 * production instructions, and signs and abbreviations as words in the book's language (speakable()). Whether a
 * paragraph is spoken at all does not depend on the language, so a plan made without it still matches the parts.
 */
export function spokenParagraphs(chapter: Chapter, language: SpeakableLanguage = null): string[] {
  const texts = chapter.content.map(plainText);
  const out = texts.map((t) => (isCodeLike(t) ? 'code' : t));
  // Runs of at least six cell-like lines are a table.
  for (let i = 0; i < texts.length;) {
    let j = i;
    while (j < texts.length && cellLike(texts[j]!)) j += 1;
    if (j - i >= 6) for (let k = i; k < j; k += 1) out[k] = 'table';
    i = Math.max(j, i + 1);
  }
  return out.map((t, i) => {
    if (t !== 'code' && t !== 'table') return speakable(t, language);
    return out[i - 1] === t ? '' : t === 'code' ? CODE_CUE : TABLE_CUE;
  });
}

export const wordCount = (chapters: Chapter[]) => chapters.reduce((n, c) => n + spokenParagraphs(c)
  .filter((t) => t !== CODE_CUE && t !== TABLE_CUE).reduce((m, t) => m + (t.match(/\S+/g)?.length ?? 0), 0), 0);

export function narrationPrice(words: number, tier: 'standard' | 'complete' = 'standard') {
  const w = Math.max(0, words);
  const standard = w <= BASE_WORDS ? BASE_PRICE_CENTS : LONG_PRICE_CENTS + Math.max(0, Math.ceil((w - LONG_WORDS) / EXTRA_WORDS)) * EXTRA_PRICE_CENTS;
  return standard + (tier === 'complete' ? COMPLETE_EXTRA_CENTS : 0);
}

/** Hours of audio and the Gemini cost in micro-dollars (a reservation adds a 50% safety margin). */
export function narrationEstimate(words: number) {
  const seconds = words / WORDS_PER_SECOND;
  const outputTokens = seconds * AUDIO_TOKENS_PER_SECOND;
  const inputTokens = words * 1.4;
  const micros = Math.ceil((outputTokens * OUTPUT_MICROS_PER_MILLION + inputTokens * INPUT_MICROS_PER_MILLION) / 1_000_000);
  return { seconds: Math.round(seconds), micros, reserveMicros: Math.ceil(micros * 1.5) };
}

/**
 * Whole paragraphs, one chapter at a time; a very long paragraph is its own segment (split at sentences
 * by the narrator if needed). The chapter title opens its first segment.
 */
export function planSegments(chapters: Chapter[], maxChars = SEGMENT_CHARS): Segment[] {
  const segments: Segment[] = [];
  chapters.forEach((chapter, ci) => {
    let start = -1, chars = 0;
    const spoken = spokenParagraphs(chapter);
    chapter.content.forEach((_p, pi) => {
      const len = spoken[pi]!.length;
      if (!len) return;
      if (start >= 0 && chars + len > maxChars) { segments.push({ chapter: ci, from: start, to: pi - 1, chars }); start = -1; chars = 0; }
      if (start < 0) { start = pi; chars = pi === firstText(chapter) ? plainText(chapter.title).length : 0; }
      chars += len;
    });
    if (start >= 0) segments.push({ chapter: ci, from: start, to: chapter.content.length - 1, chars });
  });
  return segments;
}
/** The chapter's first spoken paragraph: the title is read with it (a leading "* * *" or instruction is not spoken). */
const firstText = (c: Chapter) => spokenParagraphs(c).findIndex((p) => p.length > 0);

/** The text one step narrates: the chapter title before its first paragraph, then the paragraphs. */
export function segmentText(chapters: Chapter[], s: Segment, language: SpeakableLanguage = null) {
  const chapter = chapters[s.chapter]!;
  const paragraphs = spokenParagraphs(chapter, language).slice(s.from, s.to + 1).filter(Boolean);
  const spokenTitle = chapter.title ? speakable(plainText(chapter.title), language).replace(/[.:;,]+$/, '') : '';
  // The part that holds the first spoken paragraph opens with the title (also for parts planned before 2026-12-22,
  // which may start at an earlier paragraph that is no longer spoken).
  const first = firstText(chapter);
  const title = first >= s.from && first <= s.to && spokenTitle ? `${spokenTitle}.\n\n` : '';
  return title + paragraphs.join('\n\n');
}

/** Segments a preview listener may hear: those entirely inside the free preview. */
export function inPreview(s: Segment, preview: Chapter[]) {
  const c = preview[s.chapter];
  return !!c && s.to < c.content.length;
}
