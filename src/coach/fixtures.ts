/**
 * Ready-made examples for screens and tests: single decisions, two whole hands
 * and the history of 400 hands. The decisions are real solver output for real
 * spots, so the numbers, the ranges and the advice belong together.
 */
import type { DecisionFacts, HandFacts, OptionFacts, VillainFacts } from '@/brain/types';
import type { HandState } from '@/poker/types';
import { replay } from '@/poker/script';
import type { HandScript } from '@/store/types';
import { PACKED_DECISIONS, PACKED_HANDS } from './fixtureData';
import { reviewHand } from './review';
import { sampleHands } from './sampleHands';
import type { HandReview, HandSummary } from './types';

/* ------------------------------------------------------------------ */
/* Storage: one letter per cell of a 13x13 grid                        */
/* ------------------------------------------------------------------ */

const LEVELS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

type PackedVillain = Omit<VillainFacts, 'grid'> & { readonly grid: string };

export type PackedFacts = Omit<DecisionFacts, 'rangeGrid' | 'strategyGrid' | 'villains'> & {
  readonly rangeGrid: string;
  readonly strategyGrid: readonly string[];
  readonly villains: readonly PackedVillain[];
};

export interface PackedDecision {
  readonly id: string;
  readonly title: string;
  readonly facts: PackedFacts;
}

export type PackedHand = HandScript &
  Omit<HandFacts, 'decisions' | 'handId'> & { readonly decisions: readonly PackedFacts[] };

const unpackGrid = (text: string): readonly number[] =>
  [...text].map((letter) => LEVELS.indexOf(letter) / (LEVELS.length - 1));

/** Shares of one starting hand over all options, which have to add up to 1 again after rounding. */
function unpackStrategy(rows: readonly string[]): readonly (readonly number[])[] {
  const grids = rows.map(unpackGrid);
  const totals = grids[0].map((_, cell) => grids.reduce((sum, grid) => sum + grid[cell], 0));
  return grids.map((grid) => grid.map((share, cell) => (totals[cell] > 0 ? share / totals[cell] : 0)));
}

const unpack = (packed: PackedFacts): DecisionFacts => ({
  ...packed,
  rangeGrid: unpackGrid(packed.rangeGrid),
  strategyGrid: unpackStrategy(packed.strategyGrid),
  villains: packed.villains.map((v) => ({ ...v, grid: unpackGrid(v.grid) })),
});

/* ------------------------------------------------------------------ */
/* Single decisions                                                    */
/* ------------------------------------------------------------------ */

export interface Fixture {
  readonly id: string;
  /** What happened, in a few words. */
  readonly title: string;
  readonly facts: DecisionFacts;
}

const SOLVED: readonly Fixture[] = PACKED_DECISIONS.map(({ id, title, facts }) => ({ id, title, facts: unpack(facts) }));

function find(fixtures: readonly Fixture[], id: string): DecisionFacts {
  const found = fixtures.find((f) => f.id === id);
  if (!found) throw new Error(`There is no fixture "${id}". Known: ${fixtures.map((f) => f.id).join(', ')}`);
  return found.facts;
}

/** Balanced play never folds when checking is free, so the solver does not list it. */
function foldInstead(facts: DecisionFacts): DecisionFacts {
  const fold: OptionFacts = {
    action: { kind: 'fold', to: 0 },
    allIn: false,
    freq: 0,
    ev: 0,
    noise: 0,
    rangeFreq: 0,
    response: null,
  };
  return {
    ...facts,
    chosen: 0,
    options: [fold, ...facts.options],
    strategyGrid: [facts.rangeGrid.map(() => 0), ...facts.strategyGrid],
  };
}

/** All four streets, two and more players, good and bad decisions, and one live hint. */
export const FIXTURES: readonly Fixture[] = [
  ...SOLVED,
  {
    id: 'free-fold',
    title: 'Pocket queens given up although checking was free',
    facts: foldInstead(find(SOLVED, 'thin-value')),
  },
  {
    id: 'hint',
    title: 'A hint, before anything was done',
    facts: { ...find(SOLVED, 'slow-played-set'), chosen: -1 },
  },
];

export const fixture = (id: string): DecisionFacts => find(FIXTURES, id);

/* ------------------------------------------------------------------ */
/* Whole hands                                                         */
/* ------------------------------------------------------------------ */

export interface SampleHand {
  readonly hand: HandState;
  readonly facts: HandFacts;
  readonly review: HandReview;
}

function sampleHand({ config, actions, decisions, luck, allInEv }: PackedHand): SampleHand {
  const hand = replay({ config, actions });
  const facts: HandFacts = { handId: config.id, decisions: decisions.map(unpack), luck, allInEv };
  return { hand, facts, review: reviewHand(hand, facts, 'standard') };
}

/** Top pair wins at showdown after a clear value bet was missed on the river: a good result with an expensive mistake. */
export const MISSED_VALUE: SampleHand = sampleHand(PACKED_HANDS.missedValue);

/** Aces lose an all-in from the flop against kings: a bad result without a mistake. */
export const BAD_BEAT: SampleHand = sampleHand(PACKED_HANDS.badBeat);

/* ------------------------------------------------------------------ */
/* Many hands                                                          */
/* ------------------------------------------------------------------ */

const HANDS = 400;

/**
 * 400 hands of somebody who gives up the big blind too easily and misses
 * continuation bets, and makes fewer and fewer other mistakes.
 */
export const sampleSummaries = (): readonly HandSummary[] =>
  sampleHands(HANDS, 25, (n) => ({ foldsBigBlind: 0.6, missesCbets: 0.6, slips: 0.07 - (0.055 * n) / HANDS }));
