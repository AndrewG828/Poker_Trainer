import { afterEach, describe, expect, it, vi } from 'vitest';
import { seededRng } from '@/poker/cards';
import type { ActionKind } from '@/poker/types';
import { EASE, MOVES, pace, PAUSES, springFrames, thinkTime } from './pacing';

const NORMAL = { ...MOVES, ...PAUSES };
const keys = Object.keys(NORMAL) as (keyof typeof NORMAL)[];

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('pace', () => {
  it('has the times of the design guide', () => {
    const { factor, still, ...times } = pace({ speed: 'normal', motion: 'full' });
    expect(times).toEqual(NORMAL);
    expect({ factor, still }).toEqual({ factor: 1, still: false });
    expect(times).toMatchObject({ deal: 260, dealGap: 55, bet: 240, collect: 400, flopFlip: 280, runout: 1250, resultHold: 1000 });
  });

  it.each([
    ['relaxed', 1.35],
    ['fast', 0.6],
    ['turbo', 0.3],
  ] as const)('scales everything at %s speed', (speed, factor) => {
    const times = pace({ speed, motion: 'full' });
    for (const key of keys) expect(times[key]).toBe(Math.round(NORMAL[key] * factor));
    expect(times.factor).toBe(factor);
  });

  it('plays the rest of a folded hand at 0.3 of the time', () => {
    const times = pace({ speed: 'normal', motion: 'full' }, true);
    for (const key of keys) expect(times[key]).toBe(Math.round(NORMAL[key] * 0.3));
    expect(pace({ speed: 'fast', motion: 'full' }, true).factor).toBeCloseTo(0.18);
  });

  it('fades for 150 ms instead of moving when motion is reduced, and keeps the pauses', () => {
    for (const speed of ['relaxed', 'normal', 'turbo'] as const) {
      const times = pace({ speed, motion: 'reduced' });
      expect(times.still).toBe(true);
      for (const key of Object.keys(MOVES) as (keyof typeof MOVES)[]) expect(times[key]).toBe(150);
      const moving = pace({ speed, motion: 'full' });
      for (const key of Object.keys(PAUSES) as (keyof typeof PAUSES)[]) expect(times[key]).toBe(moving[key]);
    }
  });

  it('asks the system only when the player left it to the system', () => {
    // Without a window there is nobody to ask.
    expect(pace({ speed: 'normal', motion: 'system' }).still).toBe(false);
    for (const answer of ['no-preference', 'reduce']) {
      vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === `(prefers-reduced-motion: ${answer})` }));
      expect(pace({ speed: 'normal', motion: 'system' }).still).toBe(answer === 'reduce');
      expect(pace({ speed: 'normal', motion: 'full' }).still).toBe(false);
      expect(pace({ speed: 'normal', motion: 'reduced' }).still).toBe(true);
    }
  });
});

describe('thinkTime', () => {
  const RANGES: readonly (readonly [ActionKind, number, number])[] = [
    ['fold', 350, 700],
    ['check', 400, 800],
    ['call', 600, 1100],
    ['bet', 800, 1600],
    ['raise', 800, 1600],
  ];

  it.each(RANGES)('of a %s stays between %d and %d ms, and goes up to 2600 for big decisions', (kind, shortest, longest) => {
    const rng = seededRng(1);
    const ordinary = Array.from({ length: 2000 }, () => thinkTime(kind, false, rng));
    const big = Array.from({ length: 2000 }, () => thinkTime(kind, true, rng));
    expect(Math.min(...ordinary)).toBeGreaterThanOrEqual(shortest);
    expect(Math.max(...ordinary)).toBeLessThanOrEqual(longest);
    expect(Math.min(...big)).toBeGreaterThanOrEqual(longest);
    expect(Math.max(...big)).toBeLessThanOrEqual(2600);
    // The whole range is used, and quick decisions are more common.
    expect(Math.max(...ordinary) - Math.min(...ordinary)).toBeGreaterThan(0.95 * (longest - shortest));
    expect(ordinary.filter((ms) => ms < (shortest + longest) / 2).length).toBeGreaterThan(1100);
    expect(ordinary.every(Number.isInteger)).toBe(true);
  });

  it('repeats for the same seed', () => {
    expect(thinkTime('call', true, seededRng(7))).toBe(thinkTime('call', true, seededRng(7)));
  });
});

describe('curves', () => {
  it('stay inside 0..1, because Safari runs only those off the main thread', () => {
    for (const curve of Object.values(EASE)) {
      const [, y1, , y2] = curve.match(/[\d.]+/g)!.map(Number);
      expect(curve).toMatch(/^cubic-bezier\(/);
      expect(Math.max(y1, y2)).toBeLessThanOrEqual(1);
    }
  });

  it('springs start and end where they should, with a small overshoot', () => {
    const [frames, timing] = springFrames([0], [100], ([x]) => `${x}`, { duration: 0.4, bounce: 0.3 });
    const values = frames.map((frame) => Number(frame.transform));
    expect(values[0]).toBe(0);
    expect(values.at(-1)).toBe(100);
    expect(Math.max(...values)).toBeGreaterThan(101);
    expect(Math.max(...values)).toBeLessThan(110);
    expect(timing.duration).toBeCloseTo(520);
  });
});
