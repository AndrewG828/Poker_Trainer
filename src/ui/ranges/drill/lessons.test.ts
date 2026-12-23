import { describe, expect, it } from 'vitest';
import { CLASS_COUNT, classFromName } from '@/poker/cards';
import { afterRaise, chartOf, type HandPlan } from '../testing';
import { isSound } from '../hands';
import { isObvious, lessonsOf } from './lessons';

const RAISE: HandPlan = { mix: [0, 0, 1], ev: [0, 0.5, 2] };
/** Aces and kings raise, ace-king mixes, everything else folds. */
const node = chartOf('fcr', { AA: RAISE, KK: RAISE, AKs: { mix: [0, 0.5, 0.5], ev: [0, 0.9, 1] }, AKo: RAISE, Q9o: { mix: [1, 0, 0], reach: 0 } });
const lessons = lessonsOf(afterRaise(node));
const of = (hand: string) => lessons[classFromName(hand)];
/** Per combination, so that pairs and offsuit hands compare. */
const interest = (hand: string, combos: number) => of(hand) / Math.sqrt(combos);

describe('lessonsOf', () => {
  it('prefers mixed hands, then the ones at a border', () => {
    expect(interest('AKs', 4)).toBeGreaterThan(interest('KK', 6));
    expect(interest('KK', 6)).toBeGreaterThan(10 * interest('72o', 12));
    expect(interest('QQ', 6)).toBeGreaterThan(10 * interest('72o', 12));
  });

  it('asks for an obvious hand now and then', () => {
    expect(isObvious(node, classFromName('72o'))).toBe(true);
    expect(of('72o')).toBeGreaterThan(0);
  });

  it('does not reward somebody who always folds', () => {
    // Suited aces and pairs are played, everything else is folded: the border is long, and most of it lies on the side of the folds.
    const played = ['AKs', 'AQs', 'AJs', 'ATs', 'A9s', 'AA', 'KK', 'QQ', 'JJ', 'TT', '99', '88'];
    const range = chartOf('fcr', Object.fromEntries(played.map((name) => [name, RAISE])));
    const weights = lessonsOf(afterRaise(range));
    const all = weights.reduce((sum, weight) => sum + weight, 0);
    const right = weights.reduce((sum, weight, hand) => (range.freq[0][hand] > 0.5 ? sum + weight : sum), 0);
    expect(right / all).toBeCloseTo(0.5);
  });

  it('leaves out what cannot be there', () => {
    expect(of('Q9o')).toBe(0);
    expect(lessons).toHaveLength(CLASS_COUNT);
  });

  it('leaves out hands whose numbers contradict themselves', () => {
    const rough = chartOf('fcr', { AA: { mix: [0, 0.4, 0.6], ev: [0, -4, 2] }, KK: { mix: [1, 0, 0], ev: [0, 3, 1] } });
    const potBb = 4;
    expect(isSound(rough, classFromName('AA'), potBb)).toBe(false);
    expect(isSound(rough, classFromName('KK'), potBb)).toBe(false);
    expect(lessonsOf(afterRaise(rough))[classFromName('AA')]).toBe(0);
  });
});
