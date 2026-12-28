import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { DecisionFacts, OptionFacts, Tier } from '@/brain/types';
import { classFromName, parseCards } from '@/poker/cards';
import type { ActionKind, Hole } from '@/poker/types';
import { anyLevel, anyReadDecision, between } from './arbitrary';
import { highestEv, isInRange, played, withSoundCalls } from './facts';
import { betterAgainstThem, gapTolerance, tolerance, verdict } from './grade';
import { against } from './readCases';
import { asTheyPlay } from './reads';
import { board, change, facing, open, range } from './testCases';
import { decision, hole, option, villain } from './testing';
import type { Grade, Level, Verdict } from './types';

const ORDER: readonly Grade[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];
const BB = 100;

/** Two ways to play a hand: one worth 1 bb, and the hero's, played `freq` of the time and `loss` bb worse. */
function choice(freq: number, loss: number, potBb: number, extra: { tier?: Tier; gapNoise?: number } = {}) {
  const noise = ((extra.gapNoise ?? 0) / Math.SQRT2) * BB;
  return decision({
    street: 1,
    pot: potBb * BB,
    tier: extra.tier ?? 'solver',
    options: [
      option('check', { freq: 1 - freq, ev: BB, noise }),
      option('bet', { to: 2 * BB, freq, ev: (1 - loss) * BB, noise }),
    ],
    chosen: 1,
  });
}

describe('the 21 reference cases', () => {
  const cases: readonly [string, Parameters<typeof verdict>[0], Grade, Level?][] = [
    ['15% action, tiny gap', choice(0.15, 0.02, 10), 'good'],
    ['15% action, large gap that may be noise', choice(0.15, 1.5, 20), 'good'],
    ['45% action', choice(0.45, 0, 10), 'best'],
    ['never played, 0.04 bb before the flop', choice(0, 0.04, 1.5), 'good'],
    ['never played, 0.2 bb before the flop', choice(0, 0.2, 1.5), 'inaccuracy'],
    ['never played, 0.6 bb before the flop', choice(0, 0.6, 1.5), 'mistake'],
    ['never played, 1.3 bb before the flop', choice(0, 1.3, 1.5), 'blunder'],
    ['5% action, 0.6 bb in a pot of 20', choice(0.05, 0.6, 20), 'inaccuracy'],
    ['never played, 0.6 bb in a pot of 20', choice(0, 0.6, 20), 'mistake'],
    ['never played, 3.7 bb in a pot of 20', choice(0, 3.7, 20), 'blunder'],
    ['never played, 2.4 bb in a pot of 100', choice(0, 2.4, 100), 'inaccuracy'],
    ['never played, 0.9 bb in a pot of 5', choice(0, 0.9, 5), 'mistake'],
    ['inside the measured noise', choice(0, 0.4, 20, { gapNoise: 0.2 }), 'good'],
    ['estimate, inside 5% of the pot', choice(0, 0.5, 12, { tier: 'estimate' }), 'good'],
    ['estimate, capped at a mistake', choice(0, 1.3, 12, { tier: 'estimate' }), 'mistake'],
    ['estimate, beyond doubt', choice(0, 2.5, 12, { tier: 'estimate' }), 'blunder'],
    ['multiway, capped at a mistake', choice(0, 1.3, 12, { tier: 'multiway' }), 'mistake'],
    ['beginner, half a big blind', choice(0, 0.5, 1.5), 'inaccuracy', 'beginner'],
    ['beginner, 1.3 bb', choice(0, 1.3, 1.5), 'blunder', 'beginner'],
    ['never played but worth more', choice(0, -0.8, 10), 'good'],
    ['nothing to decide', choice(0, 1, 10, { tier: 'none' }), 'best'],
  ];

  it.each(cases)('%s', (_name, facts, grade, level = 'standard') => {
    expect(verdict(facts, level).grade).toBe(grade);
  });

  it('marks the forced spot as trivial instead of grading it', () => {
    expect(verdict(choice(0, 1, 10, { tier: 'none' }), 'standard')).toMatchObject({ trivial: true, loss: 0, free: true });
  });

  it('charges nothing for a regular part of the mix, unless the gap is too large for solver error', () => {
    expect(verdict(choice(0.15, 1.5, 20), 'standard')).toMatchObject({ free: true, loss: 0, lossBb: 0, edge: false });
    expect(verdict(choice(0.15, 3, 20), 'standard')).toMatchObject({ free: false, grade: 'inaccuracy', loss: 300 });
  });

  it('never calls a gap negligible that everybody can see', () => {
    // Calling 7 bb into 21 with half the win chance it needs, where the solver is unsure by 2 bb.
    const base = choice(0, 6.6, 21, { tier: 'multiway' });
    const unsure = { ...base, options: base.options.map((o) => ({ ...o, noise: 200 })) };
    expect(verdict(unsure, 'standard')).toMatchObject({ grade: 'mistake', free: false, edge: false, unsure: true });
    // A third of a small pot is as visible.
    const small = choice(0, 0.9, 3, { tier: 'multiway', gapNoise: 0.25 });
    expect(verdict(small, 'standard')).toMatchObject({ free: false, loss: 90 });
  });

  it('has the harshest word for a lot of money, however many players there are', () => {
    expect(verdict(choice(0, 17.9, 147, { tier: 'multiway' }), 'standard').grade).toBe('blunder');
    expect(verdict(choice(0, 9, 100, { tier: 'multiway' }), 'standard').grade).toBe('mistake');
  });

  it('flags a never-played action that costs nothing as an edge case', () => {
    expect(verdict(choice(0, 0.04, 1.5), 'standard')).toMatchObject({ grade: 'good', edge: true, loss: 0 });
    expect(verdict(choice(0, 0.2, 1.5), 'standard').edge).toBe(false);
  });

  it('reports the loss in cents and in big blinds', () => {
    const v = verdict(choice(0, 3.7, 20), 'standard');
    expect(v.loss).toBe(370);
    expect(v.lossBb).toBeCloseTo(3.7, 10);
  });
});

describe('tolerance', () => {
  it('has a floor, grows with the pot and with the noise', () => {
    expect(tolerance(1.5, 0, 'solver')).toBe(0.05);
    expect(tolerance(40, 0, 'solver')).toBeCloseTo(0.4, 10);
    expect(tolerance(10, 0.2, 'solver')).toBeCloseTo(0.466, 10);
  });

  it('is wider where the numbers are less certain', () => {
    expect(tolerance(10, 0, 'multiway')).toBeCloseTo(0.2, 10);
    expect(tolerance(10, 0, 'estimate')).toBeCloseTo(0.5, 10);
    expect(tolerance(1.5, 0.1, 'estimate')).toBeCloseTo(0.466, 10);
  });

  it('ends where no solver error reaches', () => {
    for (const tier of ['solver', 'multiway', 'estimate'] as const) {
      expect(tolerance(20, 5, tier)).toBeCloseTo(1.6, 10);
      expect(tolerance(3, 5, tier)).toBeCloseTo(0.5, 10);
    }
  });
});

const amount = (max: number) => between(0, max);
const tier = fc.constantFrom<Tier>('solver', 'multiway', 'estimate');
const level = fc.constantFrom<Level>('beginner', 'standard', 'expert');

/** Three to five options of all kinds with frequencies that add up to 1. */
const anyDecision = fc
  .record({
    weights: fc.array(fc.oneof(fc.constant(0), amount(1)), { minLength: 5, maxLength: 5 }),
    evs: fc.array(between(-20, 40), { minLength: 5, maxLength: 5 }),
    noises: fc.array(amount(0.3), { minLength: 5, maxLength: 5 }),
    pot: between(1.5, 400),
    facing: fc.boolean(),
    chosen: fc.nat(4),
    /** How often balanced play brings the hand here. */
    reach: fc.constantFrom(0, 0.02, 1),
    tier,
  })
  .filter(({ weights }) => weights.some((w) => w > 0))
  .map(({ weights, evs, noises, pot, facing, chosen, reach, tier }) => {
    const total = weights.reduce((a, b) => a + b, 0);
    const kinds: readonly ActionKind[] = facing
      ? ['fold', 'call', 'raise', 'raise', 'raise']
      : ['check', 'bet', 'bet', 'bet', 'bet'];
    const options = kinds.map((kind, i) =>
      option(kind, {
        to: (i + 1) * 3 * BB,
        freq: (weights[i] ?? 0) / total,
        ev: kind === 'fold' ? 0 : (evs[i] ?? 0) * BB,
        noise: (noises[i] ?? 0) * BB,
      }),
    );
    const rangeGrid = Array<number>(169).fill(reach);
    return decision({ street: 2, pot: pot * BB, toCall: facing ? pot * 30 : 0, tier, options, chosen, rangeGrid });
  });

const withEv = (options: readonly OptionFacts[], index: number, ev: number): OptionFacts[] =>
  options.map((o, i) => (i === index ? { ...o, ev } : o));

describe('properties', () => {
  it('never grades a larger loss more mildly, and never charges less for it', async () => {
    await fc.assert(
      fc.property(anyDecision, level, amount(60), (facts, lvl, drop) => {
        const me = facts.options[facts.chosen];
        if (!me) return;
        const before = verdict(facts, lvl);
        const after = verdict({ ...facts, options: withEv(facts.options, facts.chosen, me.ev - drop * BB) }, lvl);
        expect(ORDER.indexOf(after.grade)).toBeGreaterThanOrEqual(ORDER.indexOf(before.grade));
        expect(after.lossBb).toBeGreaterThanOrEqual(before.lossBb - 1e-9);
      }),
      { numRuns: 3000 },
    );
  });

  it('charges exactly when it criticises', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const v = verdict(facts, lvl);
        const fine = v.grade === 'best' || v.grade === 'good';
        expect(v.free).toBe(fine);
        expect(v.lossBb > 0).toBe(!fine);
        if (v.edge) expect(v.grade).toBe('good');
        if (v.sizeOnly) expect(fine).toBe(false);
      }),
      { numRuns: 2000 },
    );
  });

  it('does not measure a rare size by another rare size that is worth more than the best play', () => {
    // Together the three bets are played often enough to count as a kind of play, each of them alone is not.
    const bet = (to: number, ev: number): OptionFacts => option('bet', { to, freq: 0.02, ev });
    const facts = decision({ street: 1, pot: 6 * BB, options: [option('check', { freq: 0.94, ev: BB }), bet(200, 20), bet(400, 1.5 * BB), bet(600, 0)], chosen: 1 });
    const v = verdict(facts, 'standard');
    expect(v.best).toBe(0);
    expect(v.lossBb).toBeCloseTo(0.8, 10);
  });

  it('never charges more than the best option is worth more', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const v = verdict(facts, lvl);
        // A call cannot lose more than its price, whatever a rough solution says.
        const { options } = withSoundCalls(facts);
        const [me, best] = [options[facts.chosen], options[v.best]];
        if (me && best) expect(v.lossBb).toBeLessThanOrEqual(Math.max(0, best.ev - me.ev) / BB + 1e-9);
      }),
      { numRuns: 5000 },
    );
  });

  it('only recommends what balanced play really does, and nothing that is visibly worth less', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const { options, bb } = withSoundCalls(facts);
        const best = options[verdict(facts, lvl).best];
        expect(best?.freq).toBeGreaterThanOrEqual(0.035);
        for (const o of options) if (o.freq >= 0.035) expect(best?.ev).toBeGreaterThan(o.ev - 0.05 * bb);
      }),
      { numRuns: 2000 },
    );
  });

  it('recommends the usual one of several plays that are worth the same', () => {
    // A pair of eights that calls nearly always: the rare raise is a hair ahead only by chance.
    const eights = decision({
      options: [option('fold'), option('call', { to: 250, freq: 0.95, ev: 74 }), option('raise', { to: 900, freq: 0.05, ev: 75 })],
      chosen: 0,
    });
    expect(verdict(eights, 'standard')).toMatchObject({ best: 1, loss: 74 });
    // A difference that the table of options shows is one.
    const ahead = { ...eights, options: eights.options.map((o) => (o.action.kind === 'raise' ? { ...o, ev: 82 } : o)) };
    expect(verdict(ahead, 'standard').best).toBe(2);
  });

  it('never charges for an action that is played at least a tenth of the time, unless it is far behind', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const me = facts.options[facts.chosen];
        if (!me || me.freq < 0.1 || !isInRange(facts)) return;
        const gap = Math.max(...facts.options.map((o) => o.ev)) - me.ev;
        const v = verdict(facts, lvl);
        if (gap <= 0.08 * facts.pot) expect(v.free).toBe(true);
        else expect(v.free || v.grade === 'inaccuracy').toBe(true);
      }),
      { numRuns: 2000 },
    );
  });
});

describe('action first, size second', () => {
  const flop = (chosen: number, freqs: readonly [number, number, number], evs: readonly [number, number, number]) =>
    decision({
      street: 1,
      pot: 10 * BB,
      options: [
        option('check', { freq: freqs[0], ev: evs[0] * BB }),
        option('bet', { to: 3.3 * BB, freq: freqs[1], ev: evs[1] * BB }),
        option('bet', { to: 12 * BB, freq: freqs[2], ev: evs[2] * BB }),
      ],
      chosen,
    });

  it('calls the right action with a poor size a size error', () => {
    const v = verdict(flop(2, [0.4, 0.6, 0], [6, 6, 5.2]), 'standard');
    expect(v).toMatchObject({ sizeOnly: true, free: false, best: 1 });
    expect(v.grade).toBe('mistake');
    expect(v.lossBb).toBeCloseTo(0.8, 10);
  });

  it('does not blame the size when betting itself was wrong', () => {
    const v = verdict(flop(2, [1, 0, 0], [6, 5.9, 5.2]), 'standard');
    expect(v.sizeOnly).toBe(false);
    expect(v.lossBb).toBeCloseTo(0.8, 10);
  });

  it('accepts a size that is one of several in a mix, even if each is rare', () => {
    expect(verdict(flop(1, [0.88, 0.06, 0.06], [6, 5.8, 5.8]), 'standard')).toMatchObject({ grade: 'good', free: true });
  });

  it('does not let a rare size hide behind a common action', () => {
    const v = verdict(flop(2, [0.49, 0.49, 0.02], [6, 6, 2]), 'standard');
    expect(v).toMatchObject({ grade: 'blunder', sizeOnly: true });
  });

  it('never calls the size of a good raise a blunder before the flop, unless it costs a lot', () => {
    const raise = (loss: number) =>
      verdict(
        decision({
          street: 0,
          pot: 4 * BB,
          toCall: 1.5 * BB,
          options: [
            option('fold', { ev: 0 }),
            option('raise', { to: 11 * BB, freq: 1, ev: 12 * BB }),
            option('raise', { to: 15 * BB, freq: 0, ev: (12 - loss) * BB }),
          ],
          chosen: 2,
        }),
        'standard',
      );
    expect(raise(2.2)).toMatchObject({ grade: 'mistake', sizeOnly: true });
    expect(raise(6)).toMatchObject({ grade: 'blunder', sizeOnly: true });
  });

  it('compares an unusual size with the best option when it beats the usual sizes', () => {
    const v = verdict(flop(2, [0.94, 0.06, 0], [10, 5, 9]), 'standard');
    expect(v).toMatchObject({ sizeOnly: false, free: false });
    expect(v.lossBb).toBeCloseTo(1, 10);
  });

  it('measures a size against the noise of the sizes, not of the check', () => {
    const noisy = (check: number, usual: number) =>
      decision({
        street: 1,
        pot: 10 * BB,
        options: [
          option('check', { freq: 0.5, ev: 5.01 * BB, noise: check * BB }),
          option('bet', { to: 3 * BB, freq: 0.5, ev: 5 * BB, noise: usual * BB }),
          option('bet', { to: 7 * BB, freq: 0, ev: 4.2 * BB }),
        ],
        chosen: 2,
      });
    expect(verdict(noisy(0, 0.5), 'standard')).toMatchObject({ grade: 'good', free: true });
    expect(verdict(noisy(0.5, 0), 'standard')).toMatchObject({ grade: 'mistake', sizeOnly: true, loss: 80 });
  });

  it('names the size as an edge case when it costs nothing', () => {
    expect(verdict(flop(2, [0.4, 0.6, 0], [6, 6, 5.95]), 'standard')).toMatchObject({ grade: 'good', edge: true, free: true });
  });
});

describe('a hand that balanced play never brings here', () => {
  /** Raised 27% of the time in the solution, although it is worth far less than a call. */
  const raise = (loss: number, reach: number) =>
    decision({
      street: 2,
      pot: 32 * BB,
      toCall: 8 * BB,
      options: [
        option('fold', { freq: 0, ev: 0 }),
        option('call', { to: 8 * BB, freq: 0.73, ev: 9 * BB }),
        option('raise', { to: 30 * BB, freq: 0.27, ev: (9 - loss) * BB }),
      ],
      rangeGrid: Array<number>(169).fill(reach),
      chosen: 2,
    });

  it('is judged by what it costs, because its frequencies were never learned', () => {
    const v = verdict(raise(8.23, 0), 'standard');
    expect(v.grade).toBe('blunder');
    expect(v.lossBb).toBeCloseTo(8.23, 10);
    expect(verdict(raise(8.23, 1), 'standard')).toMatchObject({ grade: 'inaccuracy', loss: 823 });
  });

  it('is still excused where the difference is small', () => {
    expect(verdict(raise(0.9, 0), 'standard').free).toBe(true);
    expect(verdict(raise(1, 0), 'standard').free).toBe(false);
  });
});

describe('what a call is worth', () => {
  /** 15.3 bb to win 20.8 bb with a win chance of 41.9%. The chart for round stacks says 0.62 bb less than a fold. */
  const allIn = (extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    decision({
      street: 0,
      spot: 'vs-3bet',
      pot: 20.8 * BB,
      toCall: 15.3 * BB,
      effective: 15.3 * BB,
      equity: 0.419,
      options: [option('fold', { freq: 1, ev: 0 }), option('call', { to: 15.3 * BB, freq: 0, ev: -62, allIn: true })],
      chosen: 1,
      ...extra,
    });
  const callOf = (facts: DecisionFacts): number => withSoundCalls(facts).options[1].ev;

  it('follows from the price and the win chance once nothing but the showdown can follow', () => {
    expect(callOf(allIn())).toBe(Math.round(0.419 * 3610) - 1530);
    expect(verdict(allIn(), 'standard')).toMatchObject({ free: true, lossBb: 0 });
    // Two points short is two points of the 36 bb in the middle.
    expect(verdict(allIn({ equity: 0.4 }), 'standard').lossBb).toBeCloseTo(0.86, 10);
  });

  it('is left to the solver as long as anything else can follow', () => {
    expect(callOf(allIn({ behind: 1, opponents: 2 }))).toBe(-62);
    expect(callOf(allIn({ opponents: 2 }))).toBe(-62);
    const flop = allIn({ street: 1, spot: 'vs-bet', effective: 60 * BB });
    expect(callOf({ ...flop, options: flop.options.map((o) => ({ ...o, allIn: false })) })).toBe(-62);
  });

  it('is never less than the chips it takes', () => {
    const flop = allIn({ street: 1, spot: 'vs-bet', effective: 60 * BB });
    const options = [flop.options[0], { ...flop.options[1], allIn: false, ev: -2000 }];
    expect(callOf({ ...flop, options })).toBe(-1530);
  });
});

describe('an estimated spot', () => {
  /** Pocket nines behind a raise to 6.5 bb: going all-in for 52 bb looks far better, if hardly anybody folds. */
  const nines = (call: number, tier: Tier): DecisionFacts =>
    decision({
      street: 0,
      spot: 'vs-open',
      tier,
      pot: 9.5 * BB,
      toCall: 5.5 * BB,
      options: [
        option('fold', { to: BB, freq: 0, ev: 0 }),
        option('call', { to: 6.5 * BB, freq: 0, ev: call * BB }),
        option('raise', { to: 52.8 * BB, freq: 1, ev: 8.38 * BB, allIn: true, response: { fold: 0.11, equityWhenCalled: 0.59 } }),
      ],
      chosen: 1,
    });

  it('has the harshest word only for what does not rest on a guess about folds', () => {
    expect(verdict(nines(1.5, 'estimate'), 'standard')).toMatchObject({ grade: 'mistake', best: 2 });
    expect(verdict(nines(1.5, 'solver'), 'standard').grade).toBe('blunder');
    expect(verdict(nines(-2.5, 'estimate'), 'standard').grade).toBe('blunder');
  });
});

describe('folding for free', () => {
  const free = (best: number, tier: Tier = 'solver') =>
    decision({
      street: 1,
      pot: 6 * BB,
      tier,
      options: [option('fold', { freq: 0, ev: 0 }), option('check', { freq: 1, ev: best * BB })],
      chosen: 0,
    });

  it.each(['beginner', 'standard', 'expert'] as const)('is always a blunder (%s)', (lvl) => {
    expect(verdict(free(1.4), lvl)).toMatchObject({ grade: 'blunder', free: false, loss: 140, trivial: false });
    expect(verdict(free(0), lvl)).toMatchObject({ grade: 'blunder', free: false, loss: 0 });
    expect(verdict(free(0.01, 'none'), lvl).grade).toBe('blunder');
  });
});

describe('obvious spots', () => {
  const chart = (names: readonly string[]): number[] => {
    const grid = Array<number>(169).fill(0);
    for (const name of names) grid[classFromName(name)] = 1;
    return grid;
  };
  const invert = (grid: readonly number[]): number[] => grid.map((x) => 1 - x);
  const raises = chart(['AA', 'KK', 'QQ', 'JJ', 'AKs', 'AQs', 'AJs', 'KQs', 'AKo', 'AQo']);
  const open = (hand: string, folds: boolean, chosen: number) =>
    decision({
      street: 0,
      spot: 'open',
      hole: parseCards(hand) as unknown as Hole,
      pot: 1.5 * BB,
      toCall: BB,
      options: [
        option('fold', { freq: folds ? 1 : 0, ev: 0 }),
        option('raise', { to: 2.5 * BB, freq: folds ? 0 : 1, ev: (folds ? -0.8 : 1.2) * BB }),
      ],
      strategyGrid: [invert(raises), raises],
      chosen,
    });

  it('does not count folding seven-deuce or raising aces', () => {
    expect(verdict(open('7c2d', true, 0), 'standard')).toMatchObject({ grade: 'best', trivial: true });
    expect(verdict(open('AcAd', false, 1), 'standard')).toMatchObject({ grade: 'best', trivial: true });
  });

  it('counts a hand whose neighbour is played differently', () => {
    expect(verdict(open('AcQd', false, 1), 'standard').trivial).toBe(false);
  });

  it('counts an obvious spot that was played wrong', () => {
    expect(verdict(open('AcAd', false, 0), 'standard')).toMatchObject({ grade: 'blunder', trivial: false });
  });

  it('needs a clear gap after the flop', () => {
    const river = (gap: number) =>
      decision({
        street: 3,
        pot: 10 * BB,
        toCall: 5 * BB,
        equity: (5 - gap) / 15,
        options: [option('fold', { freq: 1, ev: 0 }), option('call', { to: 5 * BB, freq: 0, ev: -gap * BB })],
        chosen: 0,
      });
    expect(verdict(river(1.2), 'standard').trivial).toBe(true);
    expect(verdict(river(0.6), 'standard').trivial).toBe(false);
  });
});

describe('what chance can explain', () => {
  const FEW = range('AKs', 'AKo', 'KQs', '88', '76s', '54s', 'JTs').map((x) => x / 2);
  const call = (had: number, extra: Partial<DecisionFacts> = {}): DecisionFacts =>
    facing({ street: 3, pot: 1800, toCall: 600, had, did: 'quiet', villains: [villain({ beaten: had, grid: FEW })], ...extra });
  const known = { villains: [villain()] };

  it('costs nothing, and beyond that only what is certain counts', () => {
    expect(verdict(call(0.22), 'standard')).toMatchObject({ grade: 'good', loss: 0 });
    const close = verdict(call(0.17), 'standard');
    expect(close).toMatchObject({ grade: 'inaccuracy', free: false, unsure: true });
    expect(close.loss).toBeGreaterThan(0);
    expect(close.loss).toBeLessThan(0.6 * 192);
    expect(verdict(call(0.17, known), 'standard')).toMatchObject({ grade: 'blunder', loss: 192 });
    expect(verdict(call(0.17, known), 'standard').unsure).toBeUndefined();
  });

  it('makes the word one step milder, however much is certain', () => {
    const certainOf = (had: number): number => verdict(call(had), 'standard').loss / 1800;
    expect(certainOf(0.12)).toBeGreaterThan(0.025);
    expect(certainOf(0.12)).toBeLessThan(0.08);
    expect(verdict(call(0.12), 'standard')).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(certainOf(0.08)).toBeGreaterThan(0.08);
    expect(verdict(call(0.08), 'standard')).toMatchObject({ grade: 'mistake', unsure: true });
  });

  it('is little where the folds decide what an all-in on the river is worth', () => {
    const shove = (ev: number, extra: Partial<DecisionFacts> = {}): Verdict => {
      const options = [
        option('fold', { freq: 1 }),
        option('call', { to: 1000, ev: -900 }),
        option('raise', { to: 8900, allIn: true, ev, response: { fold: 0.66, equityWhenCalled: 0.02 } }),
      ];
      return verdict(decision({ street: 3, pot: 4000, toCall: 1000, equity: 0.05, effective: 8900, stack: 8900, options, chosen: 2, ...extra }), 'standard');
    };
    expect(shove(-120)).toMatchObject({ grade: 'good', loss: 0 });
    expect(shove(-300)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(shove(-500)).toMatchObject({ grade: 'blunder', loss: 500 });
    expect(shove(-500, { street: 2 })).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(shove(-300, { opponents: 2 })).toMatchObject({ grade: 'good', loss: 0 });
  });

  it('hides no loss against one option because another one with rougher numbers looks better still', () => {
    const river = (ev: number): Verdict => {
      const options = [
        option('fold', { freq: 0.34 }),
        option('call', { to: 1800, freq: 0.66 }),
        option('raise', { to: 8920, allIn: true, ev, response: { fold: 0.7, equityWhenCalled: 0.02 } }),
      ];
      return verdict(decision({ street: 3, pot: 4010, toCall: 1800, equity: 0.3115, effective: 8920, stack: 8920, options, chosen: 2 }), 'standard');
    };
    expect(river(-100)).toMatchObject({ grade: 'good', loss: 0 });
    expect(river(-250)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(river(-500)).toMatchObject({ grade: 'blunder', loss: 510 });

    const options = [option('fold'), option('call', { to: 1300, ev: 2070, freq: 0.2 }), option('raise', { to: 4520, ev: 2230, freq: 0.8 })];
    const fold = verdict(decision({ street: 2, pot: 3300, toCall: 1300, equity: 0.8, opponents: 2, tier: 'multiway', options, chosen: 0 }), 'standard');
    expect(fold).toMatchObject({ grade: 'blunder', loss: 2230 });
  });

  it('is known before the flop too, where several players go on to it', () => {
    const overcall = (ev: number, noise: number): Verdict => {
      const options = [option('fold', { noise: 6, freq: 1 }), option('call', { to: 250, ev, noise })];
      return verdict(decision({ street: 0, spot: 'squeeze', options, chosen: 1, pot: 900, toCall: 250, opponents: 3, tier: 'estimate' }), 'standard');
    };
    expect(overcall(-60, 46)).toMatchObject({ grade: 'good', loss: 0 });
    expect(overcall(-90, 46)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(overcall(-90, 6)).toMatchObject({ grade: 'mistake', loss: 90 });
    expect(overcall(-200, 46)).toMatchObject({ grade: 'blunder', loss: 200 });
  });

  it('is no excuse where the case is clear', () => {
    expect(verdict(call(0.02), 'standard')).toMatchObject({ grade: 'blunder', loss: 552 });
    expect(verdict(change(call(0.6), { chosen: 0 }), 'standard')).toMatchObject({ grade: 'blunder', loss: 840 });
  });

  it('is most where a few hands decide what a raise on the river means', () => {
    const fold = (had: number, spot: DecisionFacts['spot']): Verdict => verdict(change(call(had, { spot }), { chosen: 0 }), 'standard');
    expect(fold(0.55, 'vs-raise')).toMatchObject({ grade: 'mistake', unsure: true });
    expect(fold(0.55, 'vs-bet').grade).toBe('blunder');
    expect(fold(0.75, 'vs-raise').grade).toBe('blunder');
  });

  it('is more in a crowd, where a large difference is still a mistake', () => {
    const justCalls = (gain: number): Verdict => {
      const options = [option('fold', { noise: 220 }), option('call', { to: 500, ev: 4500, noise: 230 }), option('raise', { to: 2030, ev: 4500 + gain, noise: 710, freq: 1 })];
      return verdict(decision({ options, chosen: 1, pot: 2050, toCall: 500, opponents: 3, tier: 'multiway' }), 'standard');
    };
    expect(justCalls(300)).toMatchObject({ grade: 'good', loss: 0 });
    expect(justCalls(700)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(justCalls(1960)).toMatchObject({ grade: 'blunder', loss: 1960 });
  });

  it('is more where a set just waits on the flop than where top pair does', () => {
    const check = (cards: string): Verdict =>
      verdict(open({ ...board('Kh8d3c'), hole: hole(cards), pot: 600, had: 0.8, quiet: 0.9, did: 'quiet', bet: { to: 400, fold: 0.4, called: 0.8, ev: 610 } }), 'standard');
    expect(check('AsKd')).toMatchObject({ grade: 'mistake', loss: 70 });
    expect(check('8c8s')).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(check('8c8s').loss).toBeLessThan(50);
  });

  it('is most where a set just calls on the flop, and less where a flush draw could be there', () => {
    const justCalls = (cards: string, on: string, gain: number): Verdict => {
      const options = [option('fold'), option('call', { to: 180, ev: 1500 }), option('raise', { to: 730, ev: 1500 + gain, freq: 1 })];
      return verdict(decision({ ...board(on), hole: hole(cards), options, chosen: 1, pot: 730, toCall: 180, equity: 0.9 }), 'standard');
    };
    expect(justCalls('4h4c', 'Qc8h4d', 160)).toMatchObject({ grade: 'good', loss: 0 });
    expect(justCalls('4h4c', 'Qc8h4d', 210)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(justCalls('4h4c', 'Qc8h4d', 210).loss).toBeLessThan(60);
    expect(justCalls('4h4c', 'Qh8h4d', 160)).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(justCalls('4h4c', 'Qh8h4d', 300)).toMatchObject({ grade: 'blunder', loss: 300 });
    expect(justCalls('Qd8d', 'Qc8h4d', 160)).toMatchObject({ grade: 'blunder', loss: 160 });
    expect(justCalls('4h4c', 'Qc8h4dKs', 160)).toMatchObject({ grade: 'blunder', loss: 160 });
  });

  it('excuses a regular part of the mix that may be as good as the best, even in a hand that balanced play never brings here', () => {
    const check = (freq: number): Verdict => {
      const options = [
        option('check', { ev: 1000, freq }),
        option('bet', { to: 700, ev: 1120, freq: 0.5 - freq / 2 }),
        option('bet', { to: 2000, ev: 1140, freq: 0.5 - freq / 2, noise: 100 }),
      ];
      return verdict(decision({ street: 0, pot: 2000, options, chosen: 0, rangeGrid: range() }), 'standard');
    };
    expect(check(0.4).free).toBe(true);
    expect(check(0).free).toBe(false);
  });

  it('covers a set that just calls, but not one that raises where a call is worth more', () => {
    const raises = (cards: string, extra: Partial<DecisionFacts> = {}): Verdict => {
      const options = [option('fold'), option('call', { to: 800, ev: 6000, freq: 1 }), option('raise', { to: 3140, ev: 5600 })];
      return verdict(decision({ ...board('Qh8c3d'), hole: hole(cards), options, chosen: 2, pot: 3100, toCall: 800, equity: 0.9, ...extra }), 'standard');
    };
    expect(raises('8s8d')).toMatchObject({ grade: 'inaccuracy', unsure: true });
    expect(raises('8s8d')).toEqual(raises('Qs8d'));
  });

  it('is most of all where a set just calls against several opponents, before the river', () => {
    const plays = (chosen: number, on: string, extra: Partial<DecisionFacts> = {}, callEv = 3260): Verdict => {
      const options = [option('fold'), option('call', { to: 400, ev: callEv }), option('raise', { to: 1600, ev: 4260, freq: 1 })];
      return verdict(decision({ ...board(on), hole: hole('4h4c'), options, chosen, pot: 1600, toCall: 400, equity: 0.8, opponents: 2, tier: 'multiway', ...extra }), 'standard');
    };
    for (const on of ['Kd9s4d', 'Kd9s4d7h']) {
      expect(plays(1, on)).toMatchObject({ grade: 'good', loss: 0 });
      expect(plays(0, on)).toMatchObject({ grade: 'blunder', loss: 4260 });
      expect(plays(1, on, {}, 2260)).toMatchObject({ grade: 'mistake', unsure: true });
      const certain = plays(1, on, {}, 1000);
      expect(certain).toMatchObject({ grade: 'blunder', loss: 3260 });
      expect(certain.unsure).toBeUndefined();
    }
    expect(plays(1, 'Kd9s4d7h2c')).toMatchObject({ grade: 'blunder', loss: 1000 });
    expect(plays(1, 'Kd9s4d7h', { opponents: 1, tier: 'solver' })).toMatchObject({ grade: 'blunder', loss: 1000 });
    expect(plays(1, 'Kd9s4d', { hole: hole('Kh9h') }).free).toBe(false);
  });

  it('is so much where one of several opponents has bet that a good play does not turn into a blunder', () => {
    const plays = (gap: number, extra: Partial<DecisionFacts> = {}): Verdict => {
      const options = [option('fold', { noise: 60 }), option('call', { to: 400, ev: 200, freq: 1, noise: 100 }), option('raise', { to: 1600, ev: 200 - gap, noise: 150 })];
      return verdict(decision({ ...board('Kh7h4c'), hole: hole('Ah5h'), options, chosen: 2, pot: 1600, toCall: 400, opponents: 2, tier: 'multiway', ...extra }), 'standard');
    };
    expect(plays(400)).toMatchObject({ grade: 'good', loss: 0 });
    expect(plays(700)).toMatchObject({ grade: 'mistake', unsure: true });
    expect(plays(1300)).toMatchObject({ grade: 'blunder', loss: 1300 });
    expect(plays(400, { street: 3 }).free).toBe(false);
    expect(plays(400, { opponents: 1, tier: 'solver' }).free).toBe(false);
  });

  it('never makes a blunder, nor a loss in full', async () => {
    let unsure = 0;
    await fc.assert(
      fc.property(anyDecision, anyLevel, (facts, lvl) => {
        const v = verdict(facts, lvl);
        if (!v.unsure) return;
        unsure += 1;
        const { options, chosen, street, bb } = withSoundCalls(facts);
        const top = highestEv(played(options))!;
        expect(street).toBeGreaterThan(0);
        expect(['inaccuracy', 'mistake']).toContain(v.grade);
        expect(v.lossBb).toBeGreaterThanOrEqual(0.05);
        expect(v.lossBb * bb).toBeLessThan(top.ev - options[chosen].ev);
      }),
      { numRuns: 4000 },
    );
    expect(unsure).toBeGreaterThan(100);
  });
});

describe('a live hint', () => {
  it('has no grade to give but names the best option', () => {
    const facts = { ...choice(0.2, 0.3, 10), chosen: -1 };
    expect(verdict(facts, 'standard')).toMatchObject({ best: 0, free: true, loss: 0 });
  });
});

describe('against players with a style of their own', () => {
  /** A half-pot bet on the river: 25% needed. */
  const river = (had: number, did: 'fold' | 'quiet'): DecisionFacts => facing({ street: 3, pot: 1800, toCall: 600, had, did });
  const without = (facts: DecisionFacts): DecisionFacts => ({ ...facts, reads: null });

  it('excuses an error that is right against them', () => {
    const fold = river(0.38, 'fold');
    expect(verdict(fold, 'standard')).toMatchObject({ grade: 'blunder', free: false });
    expect(verdict(against('nit', fold, { had: 0.14 }), 'standard')).toEqual({ grade: 'good', loss: 0, lossBb: 0, free: true, edge: false, sizeOnly: false, best: 1, trivial: false, read: true });
    // It does not have to be the very best play. Just as good is good enough.
    expect(verdict(against('nit', fold, { had: 0.252 }), 'standard').read).toBe(true);
  });

  it('excuses nothing that is wrong against them as well', () => {
    const fold = against('maniac', river(0.38, 'fold'), { had: 0.52 });
    expect(verdict(fold, 'standard')).toEqual(verdict(without(fold), 'standard'));
    // Less wrong is still wrong.
    expect(verdict(against('nit', river(0.38, 'fold'), { had: 0.29 }), 'standard')).toEqual(verdict(river(0.38, 'fold'), 'standard'));
  });

  it('leaves the grade of a sound play alone, however much better another one would be', () => {
    const call = against('nit', river(0.35, 'quiet'), { had: 0.11 });
    expect(betterAgainstThem(call, call.chosen)?.action.kind).toBe('fold');
    expect(verdict(call, 'standard')).toEqual(verdict(without(call), 'standard'));
    expect(verdict(call, 'standard').grade).toBe('best');
  });

  it('advises what balanced play recommends, or else what risks the least, as long as nothing is clearly better', () => {
    /** A check worth 5 bb, and two bets: balanced play takes the one with the index `usual`, and these players make this of them. */
    const advice = (usual: number, small: number, large: number): number | undefined => {
      const bet = (to: number, i: number): OptionFacts => option('bet', { to, freq: i === usual ? 1 : 0, ev: i === usual ? 700 : 400 });
      const facts = decision({ street: 3, pot: 2000, options: [option('check', { freq: usual === 0 ? 1 : 0, ev: 500 }), bet(700, 1), bet(2000, 2)], chosen: 0 });
      return betterAgainstThem(against('station', facts, { quiet: 0.25, answers: [{ fold: 0.1, called: 0.8, ev: small }, { fold: 0.2, called: 0.8, ev: large }] }), 0)?.action.to;
    };
    // 0.1 bb is within what these numbers can tell apart in a pot of 20 bb.
    expect([advice(1, 900, 910), advice(2, 900, 890)]).toEqual([700, 2000]);
    expect([advice(0, 900, 910), advice(0, 910, 900)]).toEqual([700, 700]);
    // 1 bb is not.
    expect([advice(1, 900, 1000), advice(2, 1000, 900), advice(0, 900, 1000)]).toEqual([2000, 700, 2000]);
    expect(advice(0, 505, 400)).toBeUndefined();
  });

  it('never makes it right to fold where checking is free', () => {
    const facts = open({ pot: 1000, had: 0.4, quiet: 0.4, did: 'quiet', bet: { to: 500, fold: 0.2, called: 0.2 } });
    const given = against('maniac', { ...facts, options: [option('fold'), ...facts.options], chosen: 0 }, { quiet: 0, answers: [{ fold: 0, called: 0 }] });
    expect(given.reads?.options.map((o) => o.ev)).toEqual([0, 0, -500]);
    expect(verdict(given, 'standard')).toEqual(verdict(without(given), 'standard'));
    expect(verdict(given, 'standard').grade).toBe('blunder');
  });

  it('does not take rough numbers for a reason', () => {
    // Nothing has changed except that nobody knows it exactly.
    const rough = against('nit', river(0.3, 'fold'), { had: 0.3, noise: 400 });
    expect(verdict(rough, 'standard').lossBb).toBeGreaterThan(0.4);
    expect(verdict(rough, 'standard').read).toBeUndefined();
    const call = against('nit', river(0.27, 'quiet'), { had: 0.2, noise: 400 });
    expect(betterAgainstThem(call, call.chosen)).toBeUndefined();
  });

  it('measures an error by the best play against them, not by the one that the best answer picks most often', () => {
    const facts = decision({ pot: 150, toCall: 3, options: [option('fold'), option('call', { to: 3, ev: 33, freq: 1 }), option('raise', { to: 34, ev: -17 })], chosen: 2 });
    const raise = against('nit', facts, {});
    /** The raise loses 0.26 bb. The call loses 0.03 bb or thereabouts, and nobody can tell it from the raise. */
    const results = [{ freq: 0.49, ev: 0, noise: 0 }, { freq: 0.51, ev: -3, noise: 12 }, { freq: 0, ev: -26, noise: 0 }];
    const mixed = { ...raise, reads: { ...raise.reads!, options: results.map((o) => ({ ...o, response: null })) } };
    expect(verdict(mixed, 'standard')).toEqual(verdict(without(mixed), 'standard'));
    expect(verdict(mixed, 'standard').free).toBe(false);
  });

  it('finds nothing better where nobody has a style, or where it is not known what that means', () => {
    const { reads, ...old } = against('nit', river(0.35, 'quiet'), { had: 0.11 });
    for (const facts of [old, { ...old, reads: null }, { ...old, tier: 'none' as const, reads }, { ...old, reads: { ...reads!, options: [] } }]) {
      expect(asTheyPlay(facts)).toBeNull();
      expect(betterAgainstThem(facts, facts.chosen)).toBeUndefined();
      expect(verdict(facts, 'standard').read).toBeUndefined();
    }
  });

  it('changes nothing about any verdict but to excuse an error', async () => {
    let excused = 0;
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, lvl) => {
        const [before, after] = [verdict(without(facts), lvl), verdict(facts, lvl)];
        if (after.read === undefined) {
          expect(after).toEqual(before);
          return;
        }
        excused += 1;
        expect(before.free).toBe(false);
        expect(facts.toCall > 0 || facts.options[facts.chosen].action.kind !== 'fold').toBe(true);
        const { unsure: _, ...rest } = before;
        expect(after).toEqual({ ...rest, grade: 'good', loss: 0, lossBb: 0, free: true, sizeOnly: false, edge: false, read: true });
      }),
      { numRuns: 6000 },
    );
    expect(excused).toBeGreaterThan(200);
  });

  it('excuses what earns the most against them, and nothing that is clearly behind', async () => {
    await fc.assert(
      fc.property(anyReadDecision, anyLevel, (facts, lvl) => {
        const { lossBb, free } = verdict(without(facts), lvl);
        const real = asTheyPlay(facts);
        const me = real?.options[facts.chosen];
        if (free || !real || !me || (me.action.kind === 'fold' && facts.toCall === 0)) return;
        const top = played(real.options).reduce((best, o) => (o.ev > best.ev ? o : best));
        const behind = (top.ev - me.ev) / facts.bb;
        const { read = false } = verdict(facts, lvl);
        if (behind <= 0) expect(read).toBe(true);
        if (behind > gapTolerance(real, top, me) + 0.05 || behind >= lossBb) expect(read).toBe(false);
      }),
      { numRuns: 6000 },
    );
  });
});
