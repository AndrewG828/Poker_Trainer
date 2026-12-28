import { describe, expect, it } from 'vitest';
import { BAD_BEAT, fixture, FIXTURES, MISSED_VALUE } from '@/coach/fixtures';
import { READ_CASES } from '@/coach/readCases';
import { reviewHand } from '@/coach/review';
import { CASES } from '@/coach/testCases';
import type { HandReview, Level } from '@/coach/types';
import { isJudgedAsToday, rejudged, reworded } from './rewording';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
const UNITS = ['bb', 'money'] as const;

const HANDS = [
  MISSED_VALUE,
  BAD_BEAT,
  ...[...FIXTURES, ...CASES, ...READ_CASES].map(({ facts }) => ({ hand: MISSED_VALUE.hand, facts: { ...MISSED_VALUE.facts, decisions: [facts] } })),
];

const gradesOf = ({ decisions, lossBb, focus }: HandReview) => ({ lossBb, focus, verdicts: decisions.map(({ verdict }) => verdict) });

describe('a stored review', () => {
  it('has the words that it would have been given with the level and the unit of today', () => {
    for (const { hand, facts } of HANDS) {
      for (const level of LEVELS) {
        const [inBb, inMoney] = UNITS.map((units) => reviewHand(hand, facts, level, units));
        expect(reworded(hand, inBb, level, 'money')).toEqual(inMoney);
        expect(reworded(hand, inMoney, level, 'bb')).toEqual(inBb);
      }
    }
  });

  it('keeps the grades it was given, whatever the level of today is', () => {
    let changed = 0;
    for (const { hand, facts } of HANDS) {
      const stored = reviewHand(hand, facts, 'beginner');
      const today = reworded(hand, stored, 'expert', 'bb');
      expect(gradesOf(today)).toEqual(gradesOf(stored));
      if (JSON.stringify(gradesOf(reviewHand(hand, facts, 'expert'))) !== JSON.stringify(gradesOf(stored))) changed++;
      expect(today.allInLuck).toBe(stored.allInLuck);
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('explains to an expert what it explained to a beginner', () => {
    const { hand, facts } = MISSED_VALUE;
    const text = (review: HandReview) => review.decisions.map(({ text: { body, points } }) => [body, ...points].join(' ')).join(' ');
    const stored = reviewHand(hand, facts, 'beginner');
    expect(text(reworded(hand, stored, 'expert', 'bb'))).not.toBe(text(stored));
  });
});

describe('a review by an older version', () => {
  /** As it comes back from storage. */
  const kept = (review: HandReview): HandReview => JSON.parse(JSON.stringify(review, (_, value: unknown) => (typeof value === 'number' ? Math.round(value * 1e4) / 1e4 : value)));

  it('is told from one of today, whatever the level was then', () => {
    for (const { hand, facts } of HANDS) {
      for (const level of LEVELS) expect(isJudgedAsToday(kept(reviewHand(hand, facts, level)))).toBe(true);
    }
  });

  it('gets verdict, price and words from the coach of today', () => {
    const facts = { ...MISSED_VALUE.facts, decisions: [fixture('hero-call')] };
    const today = reviewHand(MISSED_VALUE.hand, facts, 'standard');
    const [decision] = today.decisions;
    const old = { ...today, lossBb: 6.61, decisions: [{ ...decision, verdict: { ...decision.verdict, grade: 'blunder' as const, loss: 661, lossBb: 6.61, unsure: undefined } }] };
    expect(isJudgedAsToday(old)).toBe(false);
    const again = rejudged(MISSED_VALUE.hand, old, 'standard', 'bb');
    expect(again).toEqual(today);
    expect(again.lossBb).toBeLessThan(2);
  });
});
