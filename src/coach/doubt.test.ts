import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { anyDecision } from './arbitrary';
import { chanceError, chanceSpan, gapError } from './doubt';
import { board, change, facing, open, range } from './testCases';
import { hole, villain } from './testing';

const FEW = range('AKs', 'AKo', 'KQs', '88', '76s', '54s', 'JTs');

const call = (frequency: number, had: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
  facing({ street: 3, pot: 1800, toCall: 600, had, did: 'quiet', villains: [villain({ beaten: had, grid: FEW.map((x) => x * frequency) })], ...extra });

const kind = ({ options }: DecisionFacts, ...kinds: readonly string[]): OptionFacts => options.find((o) => kinds.includes(o.action.kind))!;

describe('how well the win chance is known', () => {
  it('depends on how open it is which hands get to the river', () => {
    expect(chanceError(call(1, 0.45))).toBe(0);
    expect(chanceError(call(0.5, 0.45))).toBeGreaterThan(chanceError(call(0.9, 0.45)));
    expect(chanceError(call(0.5, 0.45))).toBeGreaterThan(0.04);
    expect(chanceError(call(0.5, 0.45, { spot: 'vs-raise' }))).toBeGreaterThan(chanceError(call(0.5, 0.45)));
    const few = call(0.5, 0.45).villains.map((v) => ({ ...v, combos: 1 }));
    expect(chanceError(call(0.5, 0.45, { villains: few }))).toBeGreaterThan(chanceError(call(0.5, 0.45)));
  });

  it('is no question before the river', () => {
    expect(chanceError(call(0.5, 0.45, board('Kh8d3c6s')))).toBe(0);
    expect(chanceSpan(call(0.5, 0.45, board('Kh8d3c')))).toBeNull();
  });

  it('is good where every hand they can have wins or every one loses', () => {
    expect(chanceError(call(0.5, 1, { hole: hole('KdKs') }))).toBeLessThan(0.01);
  });

  it('is good at the price, where both answers are worth the same', () => {
    expect(chanceSpan(call(0.5, 0.25))).toBeNull();
    expect(chanceSpan(call(0.5, 0.45))).not.toBeNull();
  });

  it('gives a span of round numbers around the best guess', async () => {
    await fc.assert(
      fc.property(anyDecision, (facts) => {
        const span = chanceSpan(facts);
        if (!span) return;
        const [low, high] = span;
        expect(low).toBeGreaterThanOrEqual(0);
        expect(high).toBeLessThanOrEqual(1);
        expect(low).toBeLessThan(high);
        expect(facts.equity).toBeGreaterThanOrEqual(low - 1e-9);
        expect(facts.equity).toBeLessThanOrEqual(high + 1e-9);
        for (const end of span) expect(end * 20).toBeCloseTo(Math.round(end * 20), 9);
      }),
      { numRuns: 2000 },
    );
  });
});

describe('how well the gap between two plays is known', () => {
  const flop = (cards: string, to = 400): DecisionFacts =>
    open({ ...board('Kh8d3c'), hole: hole(cards), pot: 600, had: 0.8, quiet: 0.8, did: 'quiet', bet: { to, fold: 0.4, called: 0.7 } });
  const checkOrBet = (facts: DecisionFacts): number => gapError(facts, kind(facts, 'check'), kind(facts, 'bet'));

  it('grows with the pot that is played for', () => {
    expect(checkOrBet(flop('AsKd', 1200))).toBeGreaterThan(1.5 * checkOrBet(flop('AsKd', 400)));
  });

  it('is worse where a very strong hand waits on the flop, because what it wins later is only roughly known', () => {
    expect(checkOrBet(flop('8c8s'))).toBeGreaterThan(2 * checkOrBet(flop('AsKd')));
    const turn = (cards: string): DecisionFacts => change(flop(cards), board('Kh8d3c6s'));
    expect(checkOrBet(turn('8c8s'))).toBe(checkOrBet(turn('AsKd')));
  });

  it('is worse against several opponents, but only half as bad as the solver itself fears there', () => {
    const noisy = (facts: DecisionFacts): DecisionFacts => ({ ...facts, options: facts.options.map((o) => ({ ...o, noise: 700 })) });
    const [one, two] = [1, 2].map((opponents) => change(flop('AsKd'), { opponents }));
    expect(checkOrBet(two)).toBeGreaterThan(2 * checkOrBet(one));
    expect(checkOrBet(noisy(two))).toBeLessThan(0.6 * checkOrBet(noisy(one)));
  });

  it('follows from the win chance where a call ends the hand', () => {
    const between = (facts: DecisionFacts): number => gapError(facts, kind(facts, 'call'), kind(facts, 'fold'));
    expect(between(call(0.5, 0.45))).toBeCloseTo(chanceError(call(0.5, 0.45)) * 2400, -2);
    expect(between(call(1, 0.45))).toBeLessThan(30);
  });
});
