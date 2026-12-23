import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { OptionFacts, Tier } from '@/brain/types';
import { classFromName, parseCards } from '@/poker/cards';
import type { ActionKind, Hole } from '@/poker/types';
import { isInRange, withFloor } from './facts';
import { tolerance, verdict } from './grade';
import { decision, option } from './testing';
import type { Grade, Level } from './types';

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
    ['15% action, large gap that must be noise', choice(0.15, 2, 20), 'good'],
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

  it('charges nothing for a regular part of the mix, however large the gap looks', () => {
    expect(verdict(choice(0.15, 2, 20), 'standard')).toMatchObject({ free: true, loss: 0, lossBb: 0, edge: false });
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
});

const amount = (max: number) => fc.double({ min: 0, max, noNaN: true });
const tier = fc.constantFrom<Tier>('solver', 'multiway', 'estimate');
const level = fc.constantFrom<Level>('beginner', 'standard', 'expert');

/** Three to five options of all kinds with frequencies that add up to 1. */
const anyDecision = fc
  .record({
    weights: fc.array(fc.oneof(fc.constant(0), fc.double({ min: 0, max: 1, noNaN: true })), { minLength: 5, maxLength: 5 }),
    evs: fc.array(fc.double({ min: -20, max: 40, noNaN: true }), { minLength: 5, maxLength: 5 }),
    noises: fc.array(amount(0.3), { minLength: 5, maxLength: 5 }),
    pot: fc.double({ min: 1.5, max: 400, noNaN: true }),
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
        const { options } = withFloor(facts);
        const [me, best] = [options[facts.chosen], options[v.best]];
        if (me && best) expect(v.lossBb).toBeLessThanOrEqual(Math.max(0, best.ev - me.ev) / BB + 1e-9);
      }),
      { numRuns: 5000 },
    );
  });

  it('only recommends what balanced play really does, and nothing that is visibly worth less', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const { options, bb } = withFloor(facts);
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

  it('never charges for an action that is played at least a tenth of the time, whatever its size', async () => {
    await fc.assert(
      fc.property(anyDecision, level, (facts, lvl) => {
        const me = facts.options[facts.chosen];
        if (me && me.freq >= 0.1 && isInRange(facts)) expect(verdict(facts, lvl).free).toBe(true);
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
    expect(verdict(raise(8.23, 1), 'standard')).toMatchObject({ free: true, loss: 0 });
  });

  it('is still excused where the difference is small', () => {
    expect(verdict(raise(0.9, 0), 'standard').free).toBe(true);
    expect(verdict(raise(1, 0), 'standard').free).toBe(false);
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
        options: [option('fold', { freq: 1, ev: 0 }), option('call', { to: 5 * BB, freq: 0, ev: -gap * BB })],
        chosen: 0,
      });
    expect(verdict(river(1.2), 'standard').trivial).toBe(true);
    expect(verdict(river(0.6), 'standard').trivial).toBe(false);
  });
});

describe('a live hint', () => {
  it('has no grade to give but names the best option', () => {
    const facts = { ...choice(0.2, 0.3, 10), chosen: -1 };
    expect(verdict(facts, 'standard')).toMatchObject({ best: 0, free: true, loss: 0 });
  });
});
