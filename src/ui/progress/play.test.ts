import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { changeOf, costliestGrade, curveOf, foldingPer100, lossPer100, places } from './play';
import { decision, hand, hands } from './testHands';

describe('how well the player plays', () => {
  it('losses are counted per 100 hands', () => {
    expect(lossPer100(hands(50, (i) => ({ lossBb: i === 0 ? 3 : 0 })))).toBeCloseTo(6);
  });

  it('folding everything gives up the blinds: 1.5 bb in every round of the table', () => {
    expect(foldingPer100([hand({ players: 6 })])).toBeCloseTo(25);
    expect(foldingPer100([hand({ players: 2 })])).toBeCloseTo(75);
  });

  /** Losses that repeat in a pattern, so that the average is exact and the noise is small. */
  const steady = (count: number, average: number) => hands(count, (i) => ({ lossBb: i % 2 === 0 ? 2 * average : 0 }));

  it('a range is compared with as many hands before it', () => {
    const all = [...steady(500, 9), ...steady(100, 0.4), ...steady(100, 0.1)];
    expect(changeOf(all, 100)).toMatchObject({ trend: 'better', isSplit: false, hands: 100 });
    expect(changeOf(all, 100)?.now).toBeCloseTo(10);
    expect(changeOf(all, 100)?.before).toBeCloseTo(40);
  });

  it('without enough hands before it, a range is split in two', () => {
    const all = [...steady(150, 0.1), ...steady(150, 0.4)];
    expect(changeOf(all, 300)).toMatchObject({ trend: 'worse', isSplit: true, hands: 150 });
    expect(changeOf([...steady(20, 0.1), ...all], 300)).toMatchObject({ trend: 'worse', isSplit: true });
  });

  it('one expensive hand is no trend', () => {
    const all = hands(400, (i) => ({ lossBb: i === 350 ? 12 : i % 10 === 0 ? 0.3 : 0 }));
    expect(changeOf(all, 400)?.trend).toMatch(/same|maybe-worse/);
  });

  it('too few hands are not compared at all', () => {
    expect(changeOf(steady(99, 1), 99)).toBeNull();
    expect(changeOf(hands(200), 200)).toMatchObject({ trend: 'same', now: 0, before: 0 });
  });

  it('the curve ends with the average of the newest hands', () => {
    const all = hands(700, (i) => ({ lossBb: (i * 37) % 11 }));
    const curve = curveOf(all, 700)!;
    expect(curve.values.at(-1)).toBeCloseTo(lossPer100(all.slice(-curve.window)));
    expect(curve.times.at(-1)).toBe(all.at(-1)!.time);
    expect(curve.values).toHaveLength(curve.times.length);
  });

  it('the first points of the curve use the hands before the range', () => {
    const all = hands(300, (i) => ({ lossBb: i < 200 ? 1 : 0 }));
    const curve = curveOf(all, 100)!;
    expect(curve.times[0]).toBe(all[200].time);
    expect(curve.values[0]).toBeCloseTo((100 * (curve.window - 1)) / curve.window);
    expect(curve.values.at(-1)).toBe(0);
  });

  it('a handful of points is no curve', () => {
    expect(curveOf(hands(55), 55)).toBeNull();
    expect(curveOf(hands(60), 60)).not.toBeNull();
  });

  it('places are in order, few enough, and end with the last one', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 1, max: 30_000 }), (length) => {
        const picked = places(length);
        expect(picked.length).toBeLessThanOrEqual(400);
        expect(picked.at(-1)).toBe(length - 1);
        expect(picked[0]).toBeGreaterThanOrEqual(0);
        expect(picked.every((place, i) => i === 0 || place > picked[i - 1])).toBe(true);
      }),
    );
  });

  it('the costliest grade is the one with the largest loss, not the most frequent one', () => {
    const played = [
      hand({ decisions: [decision({}), decision({ grade: 'inaccuracy', lossBb: 0.2 }), decision({ grade: 'inaccuracy', lossBb: 0.3 })] }),
      hand({ decisions: [decision({ grade: 'blunder', lossBb: 4.5 }), decision({ trivial: true })] }),
    ];
    expect(costliestGrade(played)).toEqual({ grade: 'blunder', decisions: '25%', loss: 0.9 });
    expect(costliestGrade(hands(5))).toBeNull();
  });
});
