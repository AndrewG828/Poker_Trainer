import { describe, expect, it } from 'vitest';
import { BAD_BEAT, FIXTURES, MISSED_VALUE } from '@/coach/fixtures';
import { READ_CASES } from '@/coach/readCases';
import { reviewHand } from '@/coach/review';
import { CASES } from '@/coach/testCases';
import type { HandReview, Level } from '@/coach/types';
import { reworded } from './rewording';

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
