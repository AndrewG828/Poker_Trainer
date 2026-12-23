import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { seededRng } from '@/poker/cards';
import { addPoint, decodePoints, encodePoints, MOST_POINTS, todayChange, type WorthPoint } from './worth';

const NOON = new Date(2026, 5, 1, 12).getTime();
const DAY = 24 * 3600 * 1000;

/** A long career: every hand moves the worth, 40 seconds apart, with a break after every 200 hands. */
function career(hands: number, seed = 1) {
  const rng = seededRng(seed);
  const all: WorthPoint[] = [{ time: NOON, worth: 1_000_000, n: 0 }];
  let points: readonly WorthPoint[] = addPoint([], all[0]);
  for (let n = 1; n <= hands; n++) {
    const last = all[n - 1];
    const worth = last.worth + Math.round((rng.unit() - 0.49) * 30_000) + 1;
    const time = last.time + (n % 200 === 0 ? DAY : 40_000);
    if (worth === last.worth) {
      n--;
      continue;
    }
    all.push({ time, worth, n });
    points = addPoint(points, { time, worth });
  }
  return { all, points };
}

const range = (values: readonly number[]) => ({
  low: values.reduce((a, b) => Math.min(a, b)),
  high: values.reduce((a, b) => Math.max(a, b)),
});

describe('worth curve', () => {
  it('adds a point only when the worth changed', () => {
    const one = addPoint([], { time: 1, worth: 5 });
    expect(one).toEqual([{ time: 1, worth: 5, n: 0 }]);
    expect(addPoint(one, { time: 2, worth: 5 })).toBe(one);
    expect(addPoint(one, { time: 2, worth: 6 })).toEqual([
      { time: 1, worth: 5, n: 0 },
      { time: 2, worth: 6, n: 1 },
    ]);
  });

  it('keeps everything while the list is short', () => {
    const { all, points } = career(MOST_POINTS - 1);
    expect(points).toEqual(all);
  });

  it('never grows beyond the limit and keeps its outline', () => {
    const { all, points } = career(30_000);
    expect(points.length).toBeLessThanOrEqual(MOST_POINTS);
    expect(points.length).toBeGreaterThan(MOST_POINTS / 3);
    expect(points[0]).toEqual(all[0]);
    expect(points.at(-1)).toEqual(all.at(-1));
    expect(range(points.map((p) => p.worth))).toEqual(range(all.map((p) => p.worth)));

    // The line drawn through what is left stays close to the line through all hands.
    const { low, high } = range(all.map((p) => p.worth));
    let right = 1;
    let sum = 0;
    let worst = 0;
    for (const { n, worth } of all) {
      while (points[right].n < n) right++;
      const [a, b] = [points[right - 1], points[right]];
      const drawn = a.worth + ((b.worth - a.worth) * (n - a.n)) / (b.n - a.n);
      const error = Math.abs(drawn - worth) / (high - low);
      worst = Math.max(worst, error);
      sum += error;
    }
    expect(worst).toBeLessThan(0.12);
    expect(sum / all.length).toBeLessThan(0.02);
  });

  it('thins early and late hands alike', () => {
    const { points } = career(40_000);
    const share = (from: number, to: number) => points.filter((p) => p.n >= from && p.n < to).length;
    const parts = [0, 10_000, 20_000, 30_000].map((from) => share(from, from + 10_000));
    expect(Math.min(...parts)).toBeGreaterThan(150);
    expect(Math.max(...parts.slice(0, 3)) / Math.min(...parts)).toBeLessThan(1.6);
  });

  it('knows what happened today, also after points were thinned out', () => {
    const { all, points } = career(5000);
    let current: readonly WorthPoint[] = [];
    for (const point of all) {
      current = addPoint(current, point);
      if (point.n % 37 !== 0 && point.n % 200 > 2) continue;
      const midnight = new Date(point.time).setHours(0, 0, 0, 0);
      const before = all.findLast((p) => p.time < midnight && p.n <= point.n) ?? all[0];
      expect(todayChange(current, point.time)).toBe(point.worth - before.worth);
    }
    expect(todayChange(points, points.at(-1)!.time + 3 * DAY)).toBe(0);
    expect(todayChange([])).toBe(0);
  });

  it('stays exact when a whole career happens in one day', () => {
    let points: readonly WorthPoint[] = addPoint([], { time: NOON - DAY, worth: 100 });
    points = addPoint(points, { time: NOON - DAY + 1, worth: 777 });
    for (let n = 1; n <= 9000; n++) points = addPoint(points, { time: NOON + n, worth: n % 2 ? 1000 + n : 500 - n });
    expect(points.length).toBeLessThanOrEqual(MOST_POINTS);
    expect(todayChange(points, NOON + 9001)).toBe(500 - 9000 - 777);
  });

  it('copes with a clock that was set back', () => {
    let points = addPoint([], { time: 1000, worth: 1 });
    points = addPoint(points, { time: 9_000_000, worth: 2 });
    points = addPoint(points, { time: 2000, worth: 3 });
    expect(points.map((p) => p.time)).toEqual([1000, 2000, 2000]);
    expect(points.map((p) => p.n)).toEqual([0, 1, 2]);
  });

  it('round-trips and drops damaged entries', async () => {
    const { points } = career(50);
    expect(decodePoints(JSON.parse(JSON.stringify(encodePoints(points))))).toEqual(points);
    expect(decodePoints([[1, 5, 0], 'x', [2, 'y', 1], [3, 7, 0], [4, 8.5, 2], [5, 9, 3], [1e300, 9, 4], null])).toEqual([
      { time: 1, worth: 5, n: 0 },
      { time: 5, worth: 9, n: 3 },
    ]);
    expect(decodePoints([])).toBeNull();
    await fc.assert(
      fc.property(fc.jsonValue(), (data) => {
        const decoded = decodePoints(data);
        expect(decoded === null || decoded.every((p) => Number.isFinite(p.time) && Number.isSafeInteger(p.worth))).toBe(true);
      }),
    );
  });

  it('thinning keeps the order, both ends and the extremes for any curve', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer({ min: -(10 ** 9), max: 10 ** 9 }), { minLength: 1, maxLength: 60 }), fc.integer({ min: 40, max: 90 }), (pattern, repeat) => {
        let points: readonly WorthPoint[] = [];
        const seen: number[] = [];
        for (let i = 0; i < pattern.length * repeat; i++) {
          const worth = pattern[i % pattern.length] + i;
          points = addPoint(points, { time: NOON + i * 1000, worth });
          seen.push(worth);
        }
        expect(points.length).toBeLessThanOrEqual(MOST_POINTS);
        expect(points[0].worth).toBe(seen[0]);
        expect(points.at(-1)!.worth).toBe(seen.at(-1));
        expect(range(points.map((p) => p.worth))).toEqual(range(seen));
        expect(points.every((p, i) => i === 0 || (p.n > points[i - 1].n && p.time >= points[i - 1].time))).toBe(true);
      }),
      { numRuns: 40 },
    );
  });
});
