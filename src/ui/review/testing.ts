/** Decisions against players with a style of their own, for tests. */
import type { DecisionFacts } from '@/brain/types';
import { reviewDecision } from '@/coach/review';
import { decision, option, villain } from '@/coach/testing';
import type { ReadNote, ReviewedDecision } from '@/coach/types';

/**
 * A river that is checked to the hero. Balanced play bets 4 bb. Otis hardly ever folds, so that
 * 9 bb earn the most against them, and all chips are far too many.
 */
export const againstOtis = (chosen: number, change: Partial<DecisionFacts> = {}): DecisionFacts =>
  decision({
    street: 3,
    pot: 1200,
    equity: 0.6,
    chosen,
    villains: [villain({ name: 'Otis' })],
    options: [
      option('check', { ev: 500, freq: 0.2 }),
      option('bet', { to: 400, ev: 560, freq: 0.8 }),
      option('bet', { to: 900, ev: 300, response: { fold: 0.45 } }),
      option('bet', { to: 9700, allIn: true, ev: -200, response: { fold: 0.7, equityWhenCalled: 0.1 } }),
    ],
    offPolicy: true,
    reads: {
      players: [{ seat: 1, style: 'station' }],
      equity: 0.72,
      options: [
        { freq: 0, ev: 620, noise: 0, response: null },
        { freq: 0, ev: 790, noise: 0, response: { fold: 0.05, equityWhenCalled: 0.66, equityWhenFolded: 0.8, raise: 0.02 } },
        { freq: 1, ev: 980, noise: 0, response: { fold: 0.12, equityWhenCalled: 0.62, equityWhenFolded: 0.8, raise: 0.02 } },
        { freq: 0, ev: -5200, noise: 0, response: { fold: 0.55, equityWhenCalled: 0.1, equityWhenFolded: 0.7, raise: 0 } },
      ],
    },
    ...change,
  });

const NOTE: ReadNote = { best: 2, gainBb: 1.9, who: 'Otis', headline: 'Bet bigger', body: 'Otis calls far too much: they fold to a bet of 9 bb only 12% of the time, not 45%.' };

/** A play that is fine in balanced play, although another one earns more against Otis. */
export const missed = (chosen = 1, note: Partial<ReadNote> = {}): ReviewedDecision => {
  const facts = againstOtis(chosen);
  const best = facts.reads?.options ?? [];
  return { ...reviewDecision(facts, 'standard'), reads: { ...NOTE, gainBb: (best[NOTE.best].ev - best[chosen].ev) / facts.bb, ...note } };
};

/** The large bet: an error in balanced play, and the best there is against Otis. */
export const goodRead = (): ReviewedDecision => {
  const plain = reviewDecision(againstOtis(2), 'standard');
  return {
    ...plain,
    verdict: { ...plain.verdict, grade: 'good', loss: 0, lossBb: 0, free: true, sizeOnly: false, read: true },
    text: { ...plain.text, headline: 'Good read: bet bigger', body: 'Balanced play bets 4 bb here, but Otis calls far too much.' },
    reads: { ...NOTE, gainBb: 0 },
  };
};

/** Where balanced play makes the large bet now and then, but not as often as the small one. */
const BOTH_SIZES = [option('check', { ev: 400, freq: 0.1 }), option('bet', { to: 400, ev: 560, freq: 0.7 }), option('bet', { to: 900, ev: 490, freq: 0.2, response: { fold: 0.45 } }), option('bet', { to: 9700, allIn: true, ev: -200, response: { fold: 0.7, equityWhenCalled: 0.1 } })];

/** What the player reads before the decision, and after doing what it says. */
export const hintAgainstOtis = (): ReviewedDecision => reviewDecision(againstOtis(-1, { options: BOTH_SIZES }), 'standard');
export const followed = (): ReviewedDecision => reviewDecision(againstOtis(2, { options: BOTH_SIZES }), 'standard');
