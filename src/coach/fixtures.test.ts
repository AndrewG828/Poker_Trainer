import { describe, expect, it } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { COMBO_CLASS, COMBOS, suitOf } from '@/poker/cards';
import { score } from '@/poker/evaluator';
import { rangeEquity } from '@/poker/equity';
import { fromGrid, massWithout } from '@/poker/ranges';
import { isReview, isSummary } from '@/store/validate';
import { BAD_BEAT, FIXTURES, fixture, MISSED_VALUE, sampleSummaries } from './fixtures';
import { steps } from './line';
import { progress } from './progress';
import { reviewDecision } from './review';
import { summarize } from './summary';

const sum = (values: readonly number[]): number => values.reduce((total, x) => total + x, 0);

const ALL: readonly (readonly [string, DecisionFacts])[] = [
  ...FIXTURES.map(({ id, facts }) => [id, facts] as const),
  ...MISSED_VALUE.facts.decisions.map((facts) => [`missed value ${facts.index}`, facts] as const),
  ...BAD_BEAT.facts.decisions.map((facts) => [`bad beat ${facts.index}`, facts] as const),
];
const HEADS_UP = ALL.filter(([, facts]) => facts.opponents === 1);
const known = (facts: DecisionFacts): number[] => [...facts.hole, ...facts.board];

/** The grid has one number for all suits of a starting hand, which says too little where flushes are possible. */
const suitsDecide = ({ board }: DecisionFacts): boolean =>
  [0, 1, 2, 3].some((suit) => board.filter((card) => suitOf(card) === suit).length >= 3);

describe('what the examples show', () => {
  it.each([
    ['open-loose', 'inaccuracy', 'OPEN_LOOSE'],
    ['big-blind-overfold', 'mistake', 'BB_OVERFOLD'],
    ['queens-flat', 'inaccuracy', '3BET_VALUE_MISSED'],
    ['light-three-bet', 'best', 'MIXED'],
    ['cold-call', 'mistake', 'COLD_CALL'],
    ['squeeze-missed', 'inaccuracy', '3BET_VALUE_MISSED'],
    ['all-in-jacks', 'best', 'STACKOFF'],
    ['continuation-bet', 'best', 'CBET'],
    ['flop-overfold', 'blunder', 'MDF_TOP'],
    ['flush-draw-fold', 'blunder', 'DRAW_IMPLIED'],
    ['multiway-bluff', 'mistake', 'MULTIWAY_BLUFF'],
    ['multiway-fold', 'best', 'MULTIWAY_DEFENCE'],
    ['overpair-call', 'best', 'GOOD_CALL'],
    ['slow-played-set', 'mistake', 'SLOWPLAY_BAD'],
    ['semi-bluff', 'good', 'SEMIBLUFF'],
    ['draw-call', 'good', 'RARE_BUT_FINE'],
    ['close-call', 'best', 'BLUFFCATCH_CLOSE'],
    ['hero-call', 'blunder', 'UNDERBLUFFED'],
    ['thin-value', 'blunder', 'TOO_THIN'],
    ['blocker-bluff', 'best', 'GOOD_BLUFF'],
    ['small-bet-with-a-set', 'blunder', 'SIZE_ONLY'],
    ['river-all-in', 'good', 'RARE_BUT_FINE'],
    ['heads-up-fold', 'mistake', 'OPEN_MISSED'],
    ['heads-up-check-raise', 'blunder', 'RAISE_MISSED'],
    ['free-fold', 'blunder', 'FREE_FOLD'],
    ['hint', 'best', 'FAST_PLAY'],
  ])('%s is a %s explained by %s', (id, grade, reason) => {
    const { verdict, text } = reviewDecision(fixture(id), 'standard');
    expect([verdict.grade, text.id]).toEqual([grade, reason]);
  });

  it('covers every street, several opponents and both kinds of decisions', () => {
    const facts = FIXTURES.map((f) => f.facts);
    expect(new Set(facts.map((f) => f.street))).toEqual(new Set([0, 1, 2, 3]));
    expect(facts.some((f) => f.street > 0 && f.opponents > 1)).toBe(true);
    expect(facts.some((f) => f.chosen < 0)).toBe(true);
    expect(new Set(FIXTURES.map((f) => f.id)).size).toBe(FIXTURES.length);
  });
});

describe('the numbers in the examples', () => {
  it.each(ALL)('%s adds up', (_, facts) => {
    expect(sum(facts.options.map((o) => o.freq))).toBeCloseTo(1, 2);
    expect(sum(facts.options.map((o) => o.rangeFreq))).toBeCloseTo(1, 2);
    expect(facts.strategyGrid).toHaveLength(facts.options.length);
    for (let cell = 0; cell < 169; cell++) {
      const total = sum(facts.strategyGrid.map((grid) => grid[cell]));
      expect(total === 0 || Math.abs(total - 1) < 1e-9).toBe(true);
    }
    for (const { grid, classes, beaten, combos, width } of facts.villains) {
      expect(grid).toHaveLength(169);
      const left = 50 - facts.board.length;
      expect(width).toBeCloseTo(combos / ((left * (left - 1)) / 2), 2);
      if (facts.street === 0) continue;
      expect(sum(classes.map((c) => c.share))).toBeCloseTo(1, 2);
      expect(sum(classes.map((c) => c.share * c.beaten))).toBeCloseTo(beaten, 2);
    }
    if (facts.next) expect(facts.next.hit).toBeCloseTo(facts.next.outs / (50 - facts.board.length), 3);
    // The raise itself, against the pot after the bet before it was called. Cold callers and blinds change the sum.
    if (facts.street > 0 && facts.toCall > 0) expect(facts.betFaced).toBeCloseTo(facts.toCall / (facts.pot - facts.toCall), 3);
    if (facts.spot === 'vs-open') expect(facts.betFaced).toBeCloseTo((250 - 100) / (150 + 100), 3);
    expect(facts.effective).toBeLessThanOrEqual(facts.stack);
    expect(facts.effective).toBeGreaterThanOrEqual(facts.toCall);
  });

  it.each(ALL)('%s: the range takes each option as often as its hands do', (_, facts) => {
    const weights = Array<number>(169).fill(0);
    COMBOS.forEach((cards, combo) => {
      const cell = COMBO_CLASS[combo];
      if (!cards.some((card) => facts.board.includes(card))) weights[cell] += facts.rangeGrid[cell];
    });
    facts.options.forEach((o, i) => {
      const share = sum(weights.map((w, cell) => w * facts.strategyGrid[i][cell])) / sum(weights);
      // The opponent's cards make some of these hands less likely, which the grid does not show.
      expect(Math.abs(share - o.rangeFreq)).toBeLessThan(0.06);
    });
  });

  it.each(HEADS_UP.filter(([, facts]) => !suitsDecide(facts)))('%s: win chance and lead against the range in the grid', (_, facts) => {
    const [{ grid, combos, beaten }] = facts.villains;
    const range = fromGrid(grid);
    expect(Math.abs(massWithout(range, known(facts)) / combos - 1)).toBeLessThan(0.1);
    // The grid shows the average of each starting hand. After the flop its suits are played differently.
    expect(Math.abs(rangeEquity(facts.hole, range, facts.board) - facts.equity)).toBeLessThan(facts.street === 0 ? 0.015 : 0.04);
    if (facts.street === 0) return;
    const mine = score(known(facts));
    let mass = 0;
    let behind = 0;
    COMBOS.forEach((cards, combo) => {
      if (range[combo] === 0 || cards.some((card) => known(facts).includes(card))) return;
      const difference = mine - score([...cards, ...facts.board]);
      mass += range[combo];
      behind += range[combo] * (difference > 0 ? 1 : difference === 0 ? 0.5 : 0);
    });
    expect(Math.abs(behind / mass - beaten)).toBeLessThan(0.06);
  });

  it.each(HEADS_UP)('%s: folding and calling hands together give the whole win chance', (_, facts) => {
    for (const { response } of facts.options) {
      if (!response) continue;
      const { fold, equityWhenFolded, equityWhenCalled } = response;
      expect(Math.abs(fold * equityWhenFolded + (1 - fold) * equityWhenCalled - facts.equity)).toBeLessThan(0.02);
    }
  });

  it('leaves nothing open on the river: the chance to win is the share of hands beaten, and the value of a call follows from it', () => {
    const rivers = HEADS_UP.filter(([, f]) => f.street === 3);
    for (const [, facts] of rivers) expect(facts.equity).toBeCloseTo(facts.villains[0].beaten, 2);
    const calls = rivers.filter(([, f]) => f.toCall > 0);
    expect(calls.length).toBeGreaterThanOrEqual(3);
    for (const [, facts] of calls) {
      const call = facts.options.find((o) => o.action.kind === 'call');
      const value = facts.equity * (facts.pot + facts.toCall) - facts.toCall;
      expect(Math.abs((call?.ev ?? Infinity) - value)).toBeLessThan(0.05 * facts.bb);
    }
  });
});

describe.each([
  ['missed value', MISSED_VALUE],
  ['bad beat', BAD_BEAT],
])('the whole hand "%s"', (_, { hand, facts, review }) => {
  it('is finished, and its decisions are the ones the hero made', () => {
    expect(hand.over).toBe(true);
    const own = steps(hand).filter((step) => step.seat === 0);
    expect(facts.decisions.map((d) => d.event)).toEqual(own.map((step) => step.event));
    facts.decisions.forEach((d, i) => {
      const { before, action, street } = own[i];
      expect(d.options[d.chosen].action).toEqual(action);
      expect(d.street).toBe(street);
      expect(d.board).toEqual(before.board);
      expect(d.pot).toBe(before.pot);
      expect(d.toCall).toBe(before.currentBet - before.players[0].bet);
      expect(d.stack).toBe(before.players[0].stack);
    });
  });

  it('can be stored', () => {
    expect(isReview(review)).toBe(true);
    expect(isSummary(summarize(hand, review, { time: 0, practice: false }))).toBe(true);
  });
});

describe('the two results', () => {
  it('names the expensive check although the hand was won', () => {
    const { review } = MISSED_VALUE;
    expect(review.net).toBeGreaterThan(0);
    expect(review.outcome.label).toBe('Chance missed');
    expect(review.decisions[review.focus].text.id).toBe('VALUE_MISSED');
    expect(review.lossBb).toBeCloseTo(3.95, 1);
  });

  it('keeps the bad beat apart from the play', () => {
    const { review, facts } = BAD_BEAT;
    expect(review.lossBb).toBe(0);
    expect(review.outcome.label).toBe('Bad beat');
    expect(review.net).toBe(-10_000);
    expect(review.allInLuck).toBe(review.net - (facts.allInEv?.net ?? 0));
  });
});

describe('the history', () => {
  const hands = sampleSummaries();

  it('is always the same and can be stored', () => {
    expect(hands).toHaveLength(400);
    expect(sampleSummaries()).toEqual(hands);
    expect(hands.every(isSummary)).toBe(true);
    expect(hands.every((hand, i) => i === 0 || hand.time > hands[i - 1].time)).toBe(true);
  });

  it('contains two leaks and nothing else', () => {
    expect(new Set(progress(hands).leaks.map((leak) => leak.id))).toEqual(new Set(['cbet-missed', 'bb-overfold']));
  });
});
