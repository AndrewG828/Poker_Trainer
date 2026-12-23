// @vitest-environment jsdom
import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { countTo, type CountOptions } from './counting';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
});
afterEach(() => {
  vi.useRealTimers();
});

/** Everything that is written, frame by frame. */
function written(options: CountOptions): number[] {
  const values: number[] = [];
  countTo(options, (value) => values.push(value));
  vi.advanceTimersByTime((options.delay ?? 0) + options.ms + 40);
  return values;
}

describe('countTo', () => {
  it('goes straight to its goal, and only in whole steps', async () => {
    const number = fc.integer({ min: -50_000, max: 50_000 });
    await fc.assert(
      fc.property(number, number, fc.constantFrom(1, 10, 20, 100), (from, to, step) => {
        const values = written({ from, to, step, ms: 200 });
        expect(values.at(-1)).toBe(to);
        const inOrder = [from, ...values];
        for (const [i, value] of values.entries()) {
          expect(Math.sign(value - inOrder[i]) * Math.sign(to - from)).toBeGreaterThanOrEqual(0);
          if (value !== from && value !== to) expect(value % step).toBeCloseTo(0);
        }
      }),
      { numRuns: 60 },
    );
  });

  it('waits first, and says nothing once it has been stopped', () => {
    const write = vi.fn();
    const stop = countTo({ from: 0, to: 100, step: 1, delay: 100, ms: 200 }, write);
    vi.advanceTimersByTime(90);
    expect(write).not.toHaveBeenCalled();
    vi.advanceTimersByTime(60);
    expect(write).toHaveBeenCalled();
    stop();
    write.mockClear();
    vi.advanceTimersByTime(500);
    expect(write).not.toHaveBeenCalled();
  });
});
