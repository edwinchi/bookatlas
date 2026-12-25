/**
 * Inner Atlas decks (owner request 2026-12-25): affirmations for every part of life, written by BooksAtlas (not
 * generated). Each statement has three tiers, the "Belief Bridge": a grounded truth the reader already believes, a
 * bridge that stretches a little, and the peak identity. Starting where belief is easy avoids the known backfire of
 * statements people do not believe (Wood, Perunovic & Lee 2009). Text lives per language in ./decks/{en,nl,fr}.ts.
 */
import { tk } from '../../i18n/core';
import type { Lang } from '../../i18n/core';
import EN from './decks/en';
import NL from './decks/nl';
import FR from './decks/fr';

export const TIERS = ['grounded', 'bridge', 'peak'] as const;
export type Tier = (typeof TIERS)[number];
export const TIER_LABEL: Record<Tier, string> = { grounded: tk('Grounded truth'), bridge: tk('Bridge'), peak: tk('Peak identity') };

export const DECKS = [
  { id: 'calm', name: tk('Calm'), body: tk('Settle your body and mind.') },
  { id: 'confidence', name: tk('Confidence'), body: tk('Trust yourself and take up your space.') },
  { id: 'work', name: tk('Money & work'), body: tk('Steady work, fair pay, calm about money.') },
  { id: 'writers', name: tk('Writers & creators'), body: tk('Keep writing, finish, and find your readers.') },
  { id: 'health', name: tk('Health'), body: tk('Care for the body that carries you.') },
  { id: 'hard-days', name: tk('Hard days'), body: tk('Gentle words for grief and heavy days.') },
] as const;
export type DeckId = (typeof DECKS)[number]['id'];

/** One statement in three tiers. */
export type Statement = Record<Tier, string>;
/** A language's text: for each deck, its statements in order (the index is the statement's id within the deck). */
export type DeckText = Record<DeckId, Statement[]>;

const TEXT: Partial<Record<Lang, DeckText>> = { en: EN, nl: NL, fr: FR };

/** The statements of a deck in a language (English when that language has none). */
export const statementsOf = (deck: DeckId, lang: Lang): Statement[] => (TEXT[lang] ?? EN)[deck] ?? EN[deck];
/** A stable id for a statement, the same in every language. */
export const statementId = (deck: DeckId, index: number) => `${deck}:${index}`;
export const ALL_TEXT = { en: EN, nl: NL, fr: FR } as const;
