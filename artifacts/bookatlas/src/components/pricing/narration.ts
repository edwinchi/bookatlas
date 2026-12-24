// The audiobook service price, as the server charges it (artifacts/api-server/src/bookatlas/narration/plan.ts), owner
// decision 2026-12-24: Standard €49 up to 60,000 words, €99 up to 150,000, then €5 per further 10,000 words, VAT
// included. Complete (character voices and the MP3 chapter files) is €40 more.
export const NARRATION = { baseCents: 4900, baseWords: 60_000, longCents: 9900, longWords: 150_000, extraCents: 500, extraWords: 10_000, completeExtraCents: 4000 } as const;

export type NarrationTier = 'standard' | 'complete';

export function narrationPriceCents(words: number, tier: NarrationTier = 'standard') {
  const w = Math.max(0, words);
  const standard = w <= NARRATION.baseWords ? NARRATION.baseCents : NARRATION.longCents + Math.max(0, Math.ceil((w - NARRATION.longWords) / NARRATION.extraWords)) * NARRATION.extraCents;
  return standard + (tier === 'complete' ? NARRATION.completeExtraCents : 0);
}

/**
 * Dutch launch bundle (owner decision 2026-12-25): for books in Dutch, a Standard audiobook in the Dutch voice plus the
 * print-ready package for €19 less than both apart: €129 up to 60,000 words (€49 + €99), €179 up to 150,000.
 */
export const NL_LAUNCH_BUNDLE = { voice: 'nl_BE-nathalie-medium', printReadyCents: 9900, savingCents: 1900 } as const;
export const launchBundleCents = (words: number) => narrationPriceCents(words, 'standard') + NL_LAUNCH_BUNDLE.printReadyCents - NL_LAUNCH_BUNDLE.savingCents;
