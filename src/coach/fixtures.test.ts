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

/** The grid has one number for all suits of a starting hand, which says too little where flushes were or are possible. */
const suitsDecide = ({ hole, board, street }: DecisionFacts): boolean =>
  [0, 1, 2, 3].some((suit) => {
    const [mine, shared] = [hole, board].map((cards) => cards.filter((card) => suitOf(card) === suit).length);
    const holdsWhatMissed = street === 3 && mine > 0;
    return shared >= (holdsWhatMissed ? 2 : 3);
  });

describe('what the examples show', () => {
  /*
   * Whether the play was right, and the reasons that fit the title. The numbers
   * are worked out again with every change of the engine or the charts, and then
   * a neighbouring reason is as good.
   */
  it.each<[id: string, play: 'right' | 'wrong', reasons: string]>([
    ['open-loose', 'wrong', 'OPEN_LOOSE'],
    ['big-blind-overfold', 'wrong', 'BB_OVERFOLD'],
    ['kings-flat', 'wrong', '3BET_VALUE_MISSED'],
    ['light-three-bet', 'right', 'PREFLOP_PRESSURE MIXED PART_OF_MIX 3BET_BLOCKER'],
    ['cold-call', 'wrong', 'COLD_CALL'],
    ['squeeze-missed', 'wrong', '3BET_VALUE_MISSED SQUEEZE_MISSED'],
    ['all-in-jacks', 'right', 'STACKOFF ROUGH_EDGE'],
    ['continuation-bet', 'right', 'CBET MIXED'],
    ['flop-overfold', 'wrong', 'MDF_TOP OVERFOLD'],
    ['flush-draw-fold', 'wrong', 'DRAW_PRICE DRAW_IMPLIED'],
    ['multiway-bluff', 'wrong', 'MULTIWAY_BLUFF'],
    ['multiway-fold', 'right', 'MULTIWAY_DEFENCE GOOD_FOLD'],
    ['overpair-call', 'right', 'GOOD_CALL MIXED'],
    ['slow-played-set', 'wrong', 'SLOWPLAY_BAD'],
    ['semi-bluff', 'right', 'SEMIBLUFF MIXED PART_OF_MIX'],
    ['draw-call', 'right', 'PRICE DRAW_PRICE DRAW_IMPLIED MIXED PART_OF_MIX RARE_BUT_FINE EDGE ROUGH_EDGE EV_ONLY'],
    ['close-call', 'right', 'BLUFFCATCH_CLOSE BLUFFCATCH MIXED'],
    ['hero-call', 'wrong', 'UNDERBLUFFED CLOSE_PRICE'],
    ['thin-value', 'wrong', 'TOO_THIN'],
    ['blocker-bluff', 'right', 'GOOD_BLUFF BLUFF_WORKS GREAT_FIND MIXED'],
    ['small-bet-with-a-set', 'wrong', 'SIZE_ONLY'],
    ['river-all-in', 'right', 'GOOD_CALL PRICE MIXED PART_OF_MIX RARE_BUT_FINE CLOSE_PRICE'],
    ['heads-up-fold', 'wrong', 'OPEN_MISSED'],
    ['heads-up-check-raise', 'wrong', 'RAISE_MISSED'],
    ['free-fold', 'wrong', 'FREE_FOLD'],
    ['hint', 'right', 'FAST_PLAY'],
  ])('%s is %s: %s', (id, play, reasons) => {
    const { verdict, text } = reviewDecision(fixture(id), 'standard');
    expect(verdict.lossBb > 0 ? 'wrong' : 'right').toBe(play);
    expect(reasons.split(' ')).toContain(text.id);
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
    // Far more than any doubt about the numbers, in a pot of 24 bb.
    expect(review.lossBb).toBeGreaterThan(2);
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
