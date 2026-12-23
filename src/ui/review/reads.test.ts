import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { reviewDecision } from '@/coach/review';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { playsOf } from './plays';
import type { Play } from './plays';
import { asPlayed, compareReal, gainOf, realPlays, scaleOf } from './reads';
import type { RealPlay } from './reads';
import { againstOtis, goodRead, missed } from './testing';

const BB: AmountUnits = { units: 'bb', bb: 100 };
const real = (d: ReviewedDecision) => realPlays(d, playsOf(d, BB));

describe('realPlays', () => {
  it('sets what a play brings against these players beside what it brings in balanced play', () => {
    expect(real(missed())?.map(({ play, ev, best }) => [play.label, play.ev, ev, best])).toEqual([
      ['All-in 97', -200, -5200, false],
      ['Bet 9', 300, 980, true],
      ['Bet 4', 560, 790, false],
      ['Check', 500, 620, false],
    ]);
  });

  it('knows nothing where nobody has a style, and where nobody has worked it out', () => {
    const balanced = reviewDecision(againstOtis(1, { offPolicy: false, reads: undefined }), 'standard');
    expect(real(balanced)).toBeNull();
    const { reads } = missed();
    expect(real({ ...balanced, reads })).toBeNull();
  });
});

describe('compareReal', () => {
  it('shows what earns most and what balanced play would do, both as they pay against these players', () => {
    expect(compareReal(real(missed()) ?? []).map(({ word, play, ev }) => [word, play.label, ev])).toEqual([
      ['Best', 'Bet 9', 980],
      ['Balanced', 'Bet 4', 790],
    ]);
  });

  it('has nothing to compare where both are the same play', () => {
    expect(compareReal(real(missed(1, { best: 1, gainBb: 0 })) ?? [])).toEqual([]);
  });
});

describe('asPlayed', () => {
  it('measures the price with the hands and folds of these players', () => {
    const played = asPlayed(goodRead());
    expect(played.facts.equity).toBe(0.72);
    expect(played.price).toMatchObject({ kind: 'bet', folds: 0.12 });
    const balanced = reviewDecision(againstOtis(1, { reads: null }), 'standard');
    expect(asPlayed(balanced)).toBe(balanced);
  });
});

describe('gainOf', () => {
  it('is what the hero has missed, or what a good read was worth more than balanced play', () => {
    expect(gainOf(missed())).toBeCloseTo(190);
    expect(gainOf(goodRead())).toBeCloseTo(190);
  });

  it('has no number for a good read that is worth no more than balanced play, and nothing to say about anything else', () => {
    const facts = againstOtis(2);
    const reads = facts.reads && { ...facts.reads, options: facts.reads.options.map((o, i) => (i === 1 ? { ...o, ev: 978 } : o)) };
    expect(gainOf({ ...goodRead(), facts: { ...facts, reads } })).toBe(0);
    expect(gainOf(missed(1, { gainBb: 0 }))).toBeNull();
    expect(gainOf({ ...goodRead(), reads: undefined })).toBeNull();
  });
});

describe('scaleOf', () => {
  const plays = (values: readonly (readonly [balanced: number, ev: number, part?: 'mine' | 'best' | 'balanced'])[]): RealPlay[] =>
    values.map(([balanced, ev, part]) => ({ play: { ev: balanced, mine: part === 'mine', best: part === 'balanced' } as Play, ev, best: part === 'best' }));

  it('reaches from the worst to the best play, and always to zero', () => {
    expect(scaleOf(plays([[900, 2400, 'best'], [1500, 1700, 'mine']]))).toEqual({ from: 0, to: 2400 });
    expect(scaleOf(plays([[30, -1990], [50, -610, 'balanced'], [0, 0, 'best']]))).toEqual({ from: -1990, to: 50 });
  });

  it('does not let a hopeless play squeeze the others', () => {
    const { from, to } = scaleOf(plays([[-200, -21000], [300, 980, 'best'], [560, 790, 'mine'], [500, 620]]));
    expect(from).toBeGreaterThan(-300);
    expect(to).toBe(980);
  });

  it('has a length even where the only play that matters is a fold', () => {
    expect(scaleOf(plays([[-900, -1400], [-150, -600], [0, 0, 'best']]))).toEqual({ from: -720, to: 0 });
  });

  it('has room for zero and for every play that matters', () => {
    const value = fc.integer({ min: -20_000, max: 20_000 });
    const part = fc.constantFrom('mine' as const, 'best' as const, 'balanced' as const, undefined);
    fc.assert(
      fc.property(fc.array(fc.tuple(value, value, part), { minLength: 1, maxLength: 8 }), (values) => {
        const all = plays(values);
        const { from, to } = scaleOf(all);
        for (const v of [0, ...all.filter(({ play, best }) => best || play.mine || play.best).flatMap(({ play, ev }) => [play.ev, ev])]) {
          expect(v).toBeGreaterThanOrEqual(from);
          expect(v).toBeLessThanOrEqual(to);
        }
      }),
    );
  });
});
