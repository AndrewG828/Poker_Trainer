import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts } from '@/brain/types';
import { anyDecision, anyLevel } from '@/coach/arbitrary';
import { reviewDecision } from '@/coach/review';
import { decision, option } from '@/coach/testing';
import type { AmountUnits } from '@/poker/format';
import { byWorth, compare, playsOf } from './plays';

const BB: AmountUnits = { units: 'bb', bb: 100 };
const MONEY: AmountUnits = { units: 'money', bb: 100 };

/** A river spot with every kind of option. The bet of 6 bb is best. */
const river = (chosen: number, change: Partial<DecisionFacts> = {}) =>
  decision({
    street: 3,
    pot: 1200,
    chosen,
    options: [
      option('check', { ev: 500, freq: 0.2 }),
      option('bet', { to: 400, ev: 560, freq: 0.1 }),
      option('bet', { to: 600, ev: 800, freq: 0.6 }),
      option('bet', { to: 9700, allIn: true, ev: 100, freq: 0.1 }),
    ],
    ...change,
  });
const plays = (facts: DecisionFacts, best: number, units = BB) => playsOf({ facts, verdict: { best } }, units);
const line = (facts: DecisionFacts, best: number) => compare(plays(facts, best)).map(({ word, play }) => `${word}: ${play.label}`);

describe('playsOf', () => {
  it('goes from the largest bet to the most passive play, as every chart does', () => {
    expect(plays(river(0), 2).map((p) => p.label)).toEqual(['All-in 97', 'Bet 6', 'Bet 4', 'Check']);
    const facing = decision({ toCall: 300, options: [option('fold'), option('call', { to: 300 }), option('raise', { to: 900 })] });
    expect(plays(facing, 1).map((p) => p.label)).toEqual(['Raise to 9', 'Call 3', 'Fold']);
  });

  it('writes amounts in the units of the player', () => {
    expect(plays(river(0), 2, MONEY).map((p) => p.label)).toEqual(['All-in $97', 'Bet $6', 'Bet $4', 'Check']);
  });

  it('names what a call costs, not what is in front afterwards', () => {
    const facts = decision({ street: 0, toCall: 150, pot: 400, options: [option('fold', { to: 100 }), option('call', { to: 250 })] });
    expect(plays(facts, 1)[0].label).toBe('Call 1.5');
  });

  it('measures every play against the best one, and calls equal what the solver cannot tell apart', () => {
    const [allIn, large, small, check] = plays(river(0), 2);
    expect([allIn.behind, small.behind, check.behind]).toEqual([700, 240, 300]);
    expect(large).toMatchObject({ behind: 'same', best: true });

    const close = river(0, { options: [option('check', { ev: 799, freq: 0.5 }), option('bet', { to: 600, ev: 800, freq: 0.5 })] });
    expect(plays(close, 1).map((p) => p.behind)).toEqual(['same', 'same']);
  });

  const blind = (raise: number, call: number, freq = 0) =>
    decision({
      street: 0,
      spot: 'vs-open',
      pot: 350,
      toCall: 150,
      options: [option('fold', { to: 100, freq: 1 - freq }), option('call', { to: 250, ev: call, freq, noise: 10 }), option('raise', { to: 1000, ev: raise, noise: 3 })],
    });
  const behind = (facts: DecisionFacts): readonly unknown[] => plays(facts, 0).map((p) => p.behind);

  it('never calls equal what shows the same average as a play that is surely worse, or a lower one', () => {
    expect(behind(blind(-16.5, -17.5))).toEqual([16.5, 17.5, 'same']);
    expect(behind(blind(-14.4, -13.6))).toEqual([14.4, 13.6, 'same']);
    expect(behind(blind(-16.5, -17.5, 0.2))).toEqual([16.5, 17.5, 'same']);
    expect(behind(blind(-25, -17.5))).toEqual([25, 'same', 'same']);
    expect(behind(blind(60, -17.5))).toEqual([-60, 'same', 'same']);
  });

  it('knows the folds only of bets', () => {
    expect(plays(river(0), 2).map((p) => p.folds)).toEqual([0.4, 0.4, 0.4, null]);
  });

  it('lists the most valuable first, led by the best play even where a play nobody makes looks better on paper', () => {
    expect(byWorth(plays(river(0), 2)).map((p) => p.label)).toEqual(['Bet 6', 'Bet 4', 'Check', 'All-in 97']);
    expect(byWorth(plays(river(0), 0)).map((p) => p.label)).toEqual(['Check', 'Bet 6', 'Bet 4', 'All-in 97']);
  });

  it('keeps every option once, with its own name and its own colour', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, fc.constantFrom(BB, MONEY), (facts, level, units) => {
        const all = playsOf(reviewDecision(facts, level), units);
        expect(all.map((p) => p.index).sort()).toEqual(facts.options.map((_, i) => i));
        expect(new Set(all.map((p) => p.label)).size).toBe(facts.options.length);
        expect(new Set(all.map((p) => p.color)).size).toBe(facts.options.length);
        for (const play of all) {
          expect(play.color).toMatch(/^#[0-9A-F]{6}$/);
          expect(play.share).toBe(facts.options[play.index].freq);
          expect(play.mine).toBe(play.index === facts.chosen);
        }
        expect(all.filter((p) => p.best)).toHaveLength(1);
      }),
    );
  });
});

describe('compare', () => {
  it('sets the play of the player against the best one', () => {
    expect(line(river(0), 2)).toEqual(['You: Check', 'Best: Bet 6']);
  });

  it('shows the runner-up when the player had the best one', () => {
    expect(line(river(2), 2)).toEqual(['You: Bet 6', 'Next: Bet 4']);
  });

  it('starts with the best play while nothing is decided', () => {
    expect(line(river(-1), 2)).toEqual(['Best: Bet 6', 'Next: Bet 4']);
  });

  it('says so when two plays are worth the same, whichever was chosen', () => {
    const options = [option('check', { ev: 799, freq: 0.5 }), option('bet', { to: 600, ev: 800, freq: 0.5 })];
    expect(line(river(0, { options }), 1)).toEqual(['You: Check', 'As good: Bet 6']);
    expect(line(river(1, { options }), 1)).toEqual(['You: Bet 6', 'As good: Check']);
  });

  const priced = (freq: number, ev: number) => decision({ street: 1, pot: 3500, toCall: 1500, options: [option('fold', { freq: 1 - freq }), option('call', { to: 1500, ev, freq, noise: 100 })] });

  it('calls nothing as good that loses and that balanced play hardly ever does', () => {
    expect(line({ ...priced(0.02, -90), chosen: -1 }, 0)).toEqual(['Best: Fold', 'Next: Call 15']);
    expect(line({ ...priced(0.02, -90), chosen: 1 }, 0)).toEqual(['You: Call 15', 'Best: Fold']);
    expect(plays(priced(0.02, -90), 0)[0].behind).toBe(90);
  });

  it('calls as good what is part of the mix, or too close to matter', () => {
    expect(line({ ...priced(0.14, -90), chosen: -1 }, 0)).toEqual(['Best: Fold', 'As good: Call 15']);
    expect(line({ ...priced(0.02, -20), chosen: -1 }, 0)).toEqual(['Best: Fold', 'As good: Call 15']);
    expect(line({ ...priced(0.02, 60), chosen: -1 }, 0)).toEqual(['Best: Fold', 'As good: Call 15']);
  });

  it('is content with a single play or none', () => {
    expect(line(river(0, { options: [option('check', { freq: 1 })] }), 0)).toEqual(['You: Check']);
    expect(line(river(0, { options: [] }), -1)).toEqual([]);
  });

  it('never calls best what is not, and never leaves out the best one without saying what is as good', async () => {
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, level) => {
        const sides = compare(playsOf(reviewDecision(facts, level), BB));
        expect(sides).toHaveLength(Math.min(2, facts.options.length));
        expect(sides.filter((s) => s.word === 'You')).toHaveLength(facts.chosen in facts.options ? 1 : 0);
        for (const { word, play } of sides) {
          expect(word === 'You').toBe(play.mine);
          if (word === 'Best') expect(play.best).toBe(true);
          if (word === 'As good') expect(play.behind).toBe('same');
        }
        expect(sides.some((s) => s.play.best)).toBe(true);
      }),
    );
  });
});
