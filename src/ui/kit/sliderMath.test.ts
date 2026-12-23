import { array, assert, constantFrom, double, integer, property } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { clamp01, nextTick, pointToValue, snapToTicks } from './sliderMath';

const share = double({ min: 0, max: 1, noNaN: true });

describe('pointToValue', () => {
  it('puts both ends where the thumb touches the edge', () => {
    expect(pointToValue(19, 338, 38)).toBe(0);
    expect(pointToValue(169, 338, 38)).toBeCloseTo(0.5);
    expect(pointToValue(319, 338, 38)).toBe(1);
  });

  it('is the inverse of where the thumb is drawn', async () => {
    await assert(
      property(share, integer({ min: 60, max: 1200 }), (value, width) => {
        expect(pointToValue(19 + value * (width - 38), width, 38)).toBeCloseTo(value, 6);
      }),
    );
  });

  it('stays in range outside the track and without any room', () => {
    expect(pointToValue(-500, 338, 38)).toBe(0);
    expect(pointToValue(9999, 338, 38)).toBe(1);
    expect(pointToValue(10, 20, 38)).toBe(0);
  });
});

describe('snapToTicks', () => {
  it('jumps onto the nearest tick in reach and nowhere else', () => {
    const ticks = [0.33, 0.34, 0.75];
    expect(snapToTicks(0.336, ticks, 300, 6)).toEqual({ value: 0.34, tick: 1 });
    expect(snapToTicks(0.5, ticks, 300, 6)).toEqual({ value: 0.5, tick: -1 });
    expect(snapToTicks(0.5, [], 300, 6)).toEqual({ value: 0.5, tick: -1 });
  });

  it('never moves the value by more than the radius', async () => {
    await assert(
      property(share, array(share, { maxLength: 6 }), integer({ min: 100, max: 900 }), integer({ min: 0, max: 12 }), (value, ticks, travel, radius) => {
        const { value: landed, tick } = snapToTicks(value, ticks, travel, radius);
        expect(Math.abs(landed - value) * travel).toBeLessThanOrEqual(radius + 1e-9);
        expect(landed).toBe(tick < 0 ? value : ticks[tick]);
      }),
    );
  });
});

describe('nextTick', () => {
  it('visits every tick once, in either direction', () => {
    const ticks = [0.75, 0.33, 0.5];
    const walk = (from: number, direction: 1 | -1) => Array.from({ length: 5 }, () => (from = nextTick(from, ticks, direction)));
    expect(walk(0, 1)).toEqual([0.33, 0.5, 0.75, 1, 1]);
    expect(walk(1, -1)).toEqual([0.75, 0.5, 0.33, 0, 0]);
  });

  it('always moves on, unless it is at the end', async () => {
    await assert(
      property(share, array(share, { maxLength: 6 }), constantFrom<1 | -1>(1, -1), (value, ticks, direction) => {
        const next = nextTick(value, ticks, direction);
        expect(next).toBe(clamp01(next));
        if (Math.abs(value - (direction > 0 ? 1 : 0)) > 1e-6) expect((next - value) * direction).toBeGreaterThan(0);
      }),
    );
  });
});
