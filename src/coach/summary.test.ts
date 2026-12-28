import { describe, expect, it } from 'vitest';
import type { DecisionFacts, HandFacts } from '@/brain/types';
import { playHand } from '@/poker/testing';
import { isSummary } from '@/store/validate';
import { BAD_BEAT, MISSED_VALUE } from './fixtures';
import { findLeaks } from './leaks';
import { against } from './readCases';
import { reviewHand } from './review';
import { summarize } from './summary';
import { facing } from './testCases';
import type { HandSummary } from './types';

const options = { time: 1_700_000_000_000, practice: false };

/** The hand of the examples with other facts about its decisions. */
const withDecisions = (decisions: readonly DecisionFacts[]): HandSummary => {
  const facts: HandFacts = { ...MISSED_VALUE.facts, decisions };
  return summarize(MISSED_VALUE.hand, reviewHand(MISSED_VALUE.hand, facts, 'standard'), options);
};

describe('summarize', () => {
  const summary = summarize(MISSED_VALUE.hand, MISSED_VALUE.review, options);

  it('keeps the table, the cards and the money', () => {
    const { config, board, result } = MISSED_VALUE.hand;
    expect(summary).toMatchObject({
      id: config.id,
      time: options.time,
      players: 6,
      position: 'BTN',
      bb: 100,
      net: result?.net[0],
      expectedNet: result?.net[0],
      hole: config.seats[0].hole,
      board,
      practice: false,
      reviewed: true,
    });
  });

  it('keeps one line per decision: what was done, what balanced play does, what it cost', () => {
    expect(summary.decisions).toHaveLength(4);
    expect(summary.decisions[3]).toMatchObject({
      street: 3,
      spot: 'checked-to',
      position: 'BTN',
      inPosition: true,
      betFaced: 0,
      did: 'passive',
      grade: 'mistake',
      templateId: 'VALUE_MISSED',
      trivial: false,
    });
    for (const { gto } of summary.decisions) expect(gto.fold + gto.passive + gto.aggressive).toBeCloseTo(1, 2);
    expect(summary.decisions.reduce((sum, d) => sum + d.lossBb, 0)).toBeCloseTo(summary.lossBb, 2);
  });

  it('takes the luck of an all-in out of the expected result', () => {
    const beaten = summarize(BAD_BEAT.hand, BAD_BEAT.review, options);
    expect(beaten.net).toBe(-10_000);
    expect(beaten.expectedNet).toBe(BAD_BEAT.facts.allInEv?.net);
  });

  it('marks practice hands', () => {
    expect(summarize(MISSED_VALUE.hand, MISSED_VALUE.review, { ...options, practice: true }).practice).toBe(true);
  });

  it('leaves out forced decisions, which say nothing about the player', () => {
    const [first, ...others] = MISSED_VALUE.facts.decisions;
    expect(withDecisions([{ ...first, tier: 'none' }, ...others]).decisions).toHaveLength(3);
  });

  it('compares a hand that balanced play never brings here with the best option instead of made-up frequencies', () => {
    const river = MISSED_VALUE.facts.decisions[3];
    const options = river.options.map((o, i) => ({ ...o, freq: i < 2 ? 0.5 : 0 }));
    const [known] = withDecisions([{ ...river, options, rangeGrid: river.rangeGrid.map(() => 1) }]).decisions;
    expect(known.gto).toEqual({ fold: 0, passive: 0.5, aggressive: 0.5 });
    const [unknown] = withDecisions([{ ...river, options, rangeGrid: river.rangeGrid.map(() => 0) }]).decisions;
    expect(unknown.gto).toEqual({ fold: 0, passive: 0, aggressive: 1 });
  });

  it('works for a hand without any decision', () => {
    const walk = playHand([20_000, 20_000, 20_000], 'f f', { button: 1 });
    const facts: HandFacts = { handId: 'walk', decisions: [], luck: [], allInEv: null };
    const review = reviewHand(walk, facts, 'standard');
    expect(review).toMatchObject({ focus: -1, lossBb: 0, net: 100 });
    const small = summarize(walk, review, options);
    expect(small).toMatchObject({ position: 'BB', net: 100, expectedNet: 100, decisions: [], lossBb: 0 });
    expect(small.flags).toMatchObject({ vpip: false, sawFlop: false, wentToShowdown: false });
    expect(isSummary(small)).toBe(true);
  });

  it('stays small in storage', () => {
    expect(JSON.stringify(summary).length).toBeLessThan(2000);
  });
});

describe('against players with a style of their own', () => {
  /** A half-pot bet on the river, with a hand that balanced play calls with every time. */
  const river = (did: 'fold' | 'quiet'): DecisionFacts => facing({ street: 3, pot: 1800, toCall: 600, had: 0.38, did });
  const [call, fold] = [{ fold: 0, passive: 1, aggressive: 0 }, { fold: 1, passive: 0, aggressive: 0 }];
  const measureOf = (facts: DecisionFacts): HandSummary['decisions'][number]['gto'] => withDecisions([facts]).decisions[0].gto;

  it('measures the hero by balanced play only where these players ask for the same', () => {
    expect(measureOf(river('fold'))).toEqual(call);
    // It is right to fold against somebody who only bets strong hands.
    expect(measureOf(against('nit', river('fold'), { had: 0.14 }))).toEqual(fold);
    // And no mistake to call where balanced play does both, but no sign of calling too much either.
    const mixed = facing({ street: 3, pot: 1800, toCall: 600, had: 0.25, did: 'quiet', mix: 0.5 });
    expect(measureOf(mixed)).toEqual({ fold: 0.5, passive: 0.5, aggressive: 0 });
    expect(measureOf(against('nit', mixed, { had: 0.09 }))).toEqual(call);
    // Against somebody who bets with anything there is no excuse for the fold.
    expect(measureOf(against('maniac', river('fold'), { had: 0.52 }))).toEqual(call);
  });

  it('takes no habit of adapting for a leak', () => {
    const leaksOf = (facts: DecisionFacts): readonly string[] => findLeaks(Array.from({ length: 40 }, () => withDecisions([facts]))).map(({ id }) => id);
    expect(leaksOf(river('fold'))).toHaveLength(1);
    expect(leaksOf(against('nit', river('fold'), { had: 0.14 }))).toEqual([]);
    expect(leaksOf(against('nit', river('quiet'), { had: 0.14 }))).toEqual([]);
    expect(leaksOf(against('maniac', river('fold'), { had: 0.52 }))).toHaveLength(1);
  });
});
