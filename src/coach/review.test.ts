import { describe, expect, it } from 'vitest';
import type { DecisionFacts, HandFacts } from '@/brain/types';
import { explain } from './explain';
import { BAD_BEAT, fixture, FIXTURES, MISSED_VALUE } from './fixtures';
import { verdict } from './grade';
import { priceBar } from './price';
import { against, READ_CASES } from './readCases';
import { readNote } from './readNote';
import { reviewDecision, reviewHand } from './review';
import { CASES, facing } from './testCases';
import type { HandReview, Level } from './types';

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];

/** The two best options are worth nearly the same. */
const CLOSE = fixture('close-call');
/** Right, not obvious, and in a small pot. */
const SMALL = fixture('light-three-bet');
/** So clear that there is nothing to learn. */
const OBVIOUS = MISSED_VALUE.facts.decisions[0];
const MISTAKE = fixture('cold-call');
const BLUNDER = fixture('thin-value');

const reviewOf = (decisions: readonly DecisionFacts[]): HandReview => {
  const facts: HandFacts = { ...MISSED_VALUE.facts, decisions };
  return reviewHand(MISSED_VALUE.hand, facts, 'standard');
};

describe('reviewDecision', () => {
  it('puts verdict, words and price of one decision together', () => {
    for (const { facts } of FIXTURES) {
      for (const level of LEVELS) {
        const v = verdict(facts, level);
        expect(reviewDecision(facts, level)).toEqual({ facts, verdict: v, text: explain(facts, v, level), price: priceBar(facts), reads: null });
      }
    }
  });

  it('adds what is said about the players who are really there, and leaves the price that of balanced play', () => {
    for (const { facts, note } of READ_CASES) {
      const v = verdict(facts, 'standard');
      const { reads, price } = reviewDecision(facts, 'standard');
      expect(reads).toEqual(readNote(facts, v, 'standard'));
      expect(reads === null).toBe(note === null);
      expect(price).toEqual(priceBar({ ...facts, reads: null }));
    }
  });
});

describe('texts in money', () => {
  const AMOUNT = /\$\d+(?:,\d{3})*(?:\.\d\d)?|\d+(?:,\d{3})*(?:\.\d)?\u00a0bb/g;
  const textOf = ({ decisions, outcome }: HandReview): string =>
    [...decisions.flatMap(({ text, reads }) => [text.headline, text.body, ...text.points, reads?.headline, reads?.body]), outcome.label, outcome.text].join('\n');
  const amounts = (text: string): number[] => [...text.matchAll(AMOUNT)].map(([found]) => Number(found.replace(/[^\d.]/g, '')));

  it('say the same as in big blinds, with every amount in the other unit', () => {
    const everything = [...FIXTURES, ...CASES, ...READ_CASES].map(({ facts }) => facts).map((d) => ({ hand: MISSED_VALUE.hand, facts: { ...MISSED_VALUE.facts, decisions: [d] } }));
    let checked = 0;
    for (const { hand, facts } of [...everything, MISSED_VALUE, BAD_BEAT]) {
      const bb = facts.decisions[0].bb / 100;
      for (const level of LEVELS) {
        const [inBb, inMoney] = (['bb', 'money'] as const).map((units) => textOf(reviewHand(hand, facts, level, units)));
        expect(inMoney.replace(AMOUNT, '#')).toBe(inBb.replace(AMOUNT, '#'));
        expect(inMoney).not.toMatch(/\bbb\b/);
        const dollars = amounts(inMoney);
        amounts(inBb).forEach((found, i) => {
          checked += 1;
          // A whole tenth of a big blind against the exact cents.
          expect(Math.abs(found - dollars[i] / bb), inMoney).toBeLessThanOrEqual(0.05 + 1e-9);
        });
      }
    }
    expect(checked).toBeGreaterThan(200);
  });
});

describe('reviewHand', () => {
  it('opens the most expensive decision, wherever it is', () => {
    expect(reviewOf([MISTAKE, BLUNDER, CLOSE]).focus).toBe(1);
    expect(reviewOf([BLUNDER, CLOSE, MISTAKE]).focus).toBe(0);
  });

  it('opens the decision that the outcome is about, whatever its grade', () => {
    // Balanced play makes this fold now and then as well, so it is no mistake, but by its own numbers it is expensive.
    const fold = fixture('flop-overfold');
    const options = fold.options.map((o, i) => ({ ...o, freq: i === fold.chosen ? 0.05 : o.action.kind === 'call' ? 0.95 : 0 }));
    const rare = { ...fold, options, rangeGrid: fold.rangeGrid.map(() => 1) };
    const [inaccuracy, mistake] = [rare, MISTAKE].map((facts) => reviewDecision(facts, 'standard').verdict);
    expect([inaccuracy.grade, mistake.grade]).toEqual(['inaccuracy', 'mistake']);
    expect(inaccuracy.lossBb).toBeGreaterThan(mistake.lossBb);
    for (const decisions of [[rare, MISTAKE], [MISTAKE, rare]]) {
      const review = reviewOf(decisions);
      expect(review.decisions[review.focus].facts).toBe(rare);
      expect(review.outcome).toEqual(reviewOf([rare]).outcome);
    }
  });

  it('opens a small error before any fine decision', () => {
    expect(reviewOf([CLOSE, fixture('open-loose')]).focus).toBe(1);
  });

  it('opens the closest decision when all were fine', () => {
    expect(reviewDecision(CLOSE, 'standard').verdict).toMatchObject({ free: true, trivial: false });
    expect(reviewOf([OBVIOUS, fixture('overpair-call'), CLOSE]).focus).toBe(2);
    expect(reviewOf([OBVIOUS, CLOSE, SMALL]).focus).toBe(1);
  });

  it('opens what these very players would have paid for before anything that was only close', () => {
    // An obvious fold on the river, as long as it is not a maniac who bets.
    const fold = facing({ street: 3, pot: 1800, toCall: 600, had: 0.02, did: 'fold' });
    const missed = against('maniac', fold, { had: 0.45 });
    expect(reviewDecision(missed, 'standard')).toMatchObject({ verdict: { free: true, trivial: true }, reads: { headline: 'Call: they bet too often' } });
    expect(reviewOf([CLOSE, missed, SMALL]).focus).toBe(1);
    expect(reviewOf([CLOSE, against('nit', fold, { had: 0.01 }), SMALL]).focus).toBe(0);
  });

  it('opens a good read before a close decision, but never before an error', () => {
    const read = against('nit', facing({ street: 3, pot: 1800, toCall: 600, had: 0.38, did: 'fold' }), { had: 0.14 });
    expect(reviewDecision(read, 'standard').verdict.read).toBe(true);
    expect(reviewOf([CLOSE, read, SMALL]).focus).toBe(1);
    expect(reviewOf([read, MISTAKE]).focus).toBe(1);
    expect(reviewOf([read]).lossBb).toBe(0);
  });

  it('opens nothing when everything was obvious or nothing happened', () => {
    expect(reviewDecision(OBVIOUS, 'standard').verdict.trivial).toBe(true);
    expect(reviewOf([OBVIOUS]).focus).toBe(-1);
    expect(reviewOf([]).focus).toBe(-1);
  });

  it('adds up what the decisions cost', () => {
    const review = reviewOf([MISTAKE, BLUNDER, CLOSE]);
    expect(review.lossBb).toBeCloseTo(verdict(MISTAKE, 'standard').lossBb + verdict(BLUNDER, 'standard').lossBb, 10);
  });

  it('separates the luck of an all-in from the result', () => {
    expect(MISSED_VALUE.review.allInLuck).toBeNull();
    const { hand, facts } = BAD_BEAT;
    const review = reviewHand(hand, facts, 'expert');
    expect(review.handId).toBe(facts.handId);
    expect(review.luck).toBe(facts.luck);
    expect(review.net - (review.allInLuck ?? 0)).toBe(facts.allInEv?.net);
  });

  it('can be read while the hand is still going on', () => {
    const { hand, facts } = MISSED_VALUE;
    const review = reviewHand({ ...hand, result: null }, facts, 'standard');
    expect(review.net).toBe(0);
    expect(review.outcome.label).toBe('Chance missed');
  });
});
