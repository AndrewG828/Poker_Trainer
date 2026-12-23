import { assert, double, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { springAt, springFrames } from './motion';

const seconds = double({ min: 0.15, max: 1.2, noNaN: true });
const bounce = double({ min: 0, max: 0.4, noNaN: true });

describe('springAt', () => {
  it('starts at rest and settles at the end', async () => {
    await assert(
      property(seconds, bounce, (duration, b) => {
        expect(springAt(0, duration, b)).toBeCloseTo(0, 9);
        expect(springAt(duration * 1.35, duration, b)).toBeCloseTo(1, 1);
        expect(springAt(duration * 4, duration, b)).toBeCloseTo(1, 4);
      }),
    );
  });

  it('overshoots only when it may bounce', () => {
    const peak = (b: number) => Math.max(...Array.from({ length: 200 }, (_, i) => springAt(i / 100, 0.5, b)));
    expect(peak(0)).toBeLessThanOrEqual(1);
    expect(peak(0.15)).toBeGreaterThan(1);
    expect(peak(0.3)).toBeGreaterThan(peak(0.15));
    expect(peak(0.3)).toBeLessThan(1.06);
  });
});

describe('springFrames', () => {
  const [frames, timing] = springFrames([0, 10], [200, -90], ([x, y]) => `translate(${x}px, ${y}px)`, { duration: 0.4, bounce: 0.15 });

  it('runs exactly from start to end', () => {
    expect(frames[0]).toMatchObject({ offset: 0, transform: 'translate(0px, 10px)' });
    expect(frames.at(-1)).toMatchObject({ offset: 1, transform: 'translate(200px, -90px)' });
    expect(timing.duration).toBeCloseTo(520);
  });

  it('has rising offsets, as element.animate demands', () => {
    const offsets = frames.map((f) => f.offset as number);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  });
});
