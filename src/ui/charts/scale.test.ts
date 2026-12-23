import { array, assert, double, integer, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { decimalsOf, formatNumber, linePath, nearestIndex, niceTicks, thin } from './scale';

const value = double({ min: -1e5, max: 1e5, noNaN: true });

describe('niceTicks', () => {
  it('picks round numbers', () => {
    expect(niceTicks(0, 100)).toEqual([0, 50, 100]);
    expect(niceTicks(0, 100, 5)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(-37, 122)).toEqual([-100, 0, 100, 200]);
    expect(niceTicks(0, 0.3)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it('encloses the data with evenly spaced ticks', async () => {
    await assert(
      property(value, value, integer({ min: 2, max: 8 }), (a, b, count) => {
        const [min, max] = [Math.min(a, b), Math.max(a, b)];
        const ticks = niceTicks(min, max, count);
        const step = ticks[1] - ticks[0];
        const slack = step * 1e-6;
        expect(ticks[0]).toBeLessThanOrEqual(min + slack);
        expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max - slack);
        expect(ticks.length).toBeLessThanOrEqual(count + 2);
        ticks.slice(1).forEach((t, i) => expect(t - ticks[i]).toBeCloseTo(step, 6));
      }),
    );
  });

  it('makes room around a line that is flat, or flat but for rounding errors', () => {
    for (const ticks of [niceTicks(5, 5), niceTicks(0.3, 0.1 + 0.2), niceTicks(1e5, 1e5 + 1e-9)]) {
      expect(new Set(ticks).size).toBe(ticks.length);
      expect(ticks[ticks.length - 1] - ticks[0]).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('niceTicks without a sensible range', () => {
  it('falls back to 0..1 when an end is missing', () => {
    for (const ticks of [niceTicks(Infinity, -Infinity), niceTicks(NaN, 3), niceTicks(0, Infinity), niceTicks(-Infinity, 0)]) expect(ticks).toEqual([0, 0.5, 1]);
  });

  it('widens a flat line in proportion, however large its value', async () => {
    await assert(
      property(double({ min: -1e17, max: 1e17, noNaN: true }), (v) => {
        const ticks = niceTicks(v, v);
        expect(ticks[0]).toBeLessThan(v);
        expect(ticks[ticks.length - 1]).toBeGreaterThan(v);
        expect(new Set(ticks).size).toBe(ticks.length);
      }),
    );
  });
});

describe('formatNumber', () => {
  it('groups the thousands and has a real minus sign', () => {
    expect([1250000, 1234.5, 0.25, -80, -1250.75].map((v) => formatNumber(v))).toEqual(['1,250,000', '1,234.5', '0.25', '\u221280', '\u22121,250.75']);
  });

  it('never writes a zero with a sign', () => {
    expect([0, -0, -0.4, 0.4].map((v) => formatNumber(v, 0))).toEqual(['0', '0', '0', '0']);
  });

  it('takes as many decimals as the values need', () => {
    expect([[0, 50], [0, 2.5], [0.25, 0.5], []].map(decimalsOf)).toEqual([0, 1, 2, 0]);
  });
});

describe('thin', () => {
  const line = (ys: readonly number[]) => ys.map((y, x) => ({ x, y }));

  it('keeps both ends, the order and the number of points', async () => {
    await assert(
      property(array(value, { minLength: 1, maxLength: 400 }), integer({ min: 3, max: 60 }), (ys, limit) => {
        const picked = thin(line(ys), limit);
        expect(picked).toHaveLength(Math.min(ys.length, limit));
        expect(picked[0]).toBe(0);
        expect(picked[picked.length - 1]).toBe(ys.length - 1);
        picked.slice(1).forEach((p, i) => expect(p).toBeGreaterThan(picked[i]));
      }),
    );
  });

  it('keeps the one big swing of a session', () => {
    const ys = Array.from({ length: 1000 }, (_, i) => (i === 613 ? 500 : Math.sin(i / 9)));
    expect(thin(line(ys), 60)).toContain(613);
  });
});

describe('nearestIndex', () => {
  it('finds what a search through the whole list finds', async () => {
    await assert(
      property(array(integer({ min: 0, max: 500 }), { minLength: 1, maxLength: 60 }), integer({ min: -50, max: 550 }), (raw, x) => {
        const xs = [...new Set(raw)].sort((a, b) => a - b);
        const found = Math.abs(xs[nearestIndex(xs, x)] - x);
        expect(found).toBe(Math.min(...xs.map((v) => Math.abs(v - x))));
      }),
    );
  });
});

describe('linePath', () => {
  it('starts with a move and cuts the decimals', () => {
    expect(linePath([{ x: 0, y: 1.26 }, { x: 10.04, y: 2 }])).toBe('M0.0 1.3L10.0 2.0');
    expect(linePath([])).toBe('');
  });
});
