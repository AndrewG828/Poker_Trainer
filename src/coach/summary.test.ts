import { describe, expect, it } from 'vitest';
import type { DecisionFacts, HandFacts } from '@/brain/types';
import { playHand } from '@/poker/testing';
import { isSummary } from '@/store/validate';
import { BAD_BEAT, MISSED_VALUE } from './fixtures';
import { reviewHand } from './review';
import { summarize } from './summary';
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
      grade: 'blunder',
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
    const [known] = withDecisions([{ ...river, options }]).decisions;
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
