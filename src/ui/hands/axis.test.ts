import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { axisOf } from './axis';

const hand = fc
  .tuple(fc.integer({ min: 1, max: 60 }), fc.array(fc.nat(), { maxLength: 12 }), fc.integer({ min: 100, max: 800 }))
  .map(([last, picks, width]) => ({ last, decisions: [...new Set(picks.map((n) => n % last))], width }));

describe('the time line of a hand', () => {
  it('gives every moment the same room as long as nothing is too close', () => {
    const { place, frameAt } = axisOf([5, 10], 20, 400);
    expect([0, 5, 7, 10, 20].map(place)).toEqual([0, 0.25, 0.35, 0.5, 1]);
    expect([0, 0.26, 0.36, 1].map(frameAt)).toEqual([0, 5, 7, 20]);
  });

  it('moves decisions apart that would cover each other', () => {
    const { place } = axisOf([10, 11, 12], 40, 180);
    expect([10, 11, 12].map((frame) => place(frame) * 180)).toEqual([45, 63, 81].map((px) => expect.closeTo(px)));
    // Also from the end of the line, which gives way to nobody.
    const { place: late } = axisOf([38, 39], 40, 180);
    expect([38, 39, 40].map((frame) => late(frame) * 180)).toEqual([144, 162, 180].map((px) => expect.closeTo(px)));
  });

  it('keeps the order of all moments, both ends, and the way back from a place to its moment', async () => {
    await fc.assert(
      fc.property(hand, ({ last, decisions, width }) => {
        const { place, frameAt } = axisOf(decisions, last, width);
        const places = Array.from({ length: last + 1 }, (_, frame) => place(frame));
        expect(places[0]).toBe(0);
        expect(places[last]).toBeCloseTo(1);
        places.forEach((at, frame) => {
          if (frame > 0) expect(at).toBeGreaterThan(places[frame - 1]);
          expect(frameAt(at)).toBe(frame);
        });
      }),
    );
  });

  it('has room for all marks, and shares it fairly when there is not enough', async () => {
    await fc.assert(
      fc.property(hand, ({ last, decisions, width }) => {
        const { place } = axisOf(decisions, last, width);
        const marks = [...new Set([0, ...decisions, last])].sort((a, b) => a - b).map((frame) => place(frame) * width);
        const least = Math.min(18, width / (marks.length - 1));
        marks.forEach((at, i) => i > 0 && expect(at - marks[i - 1]).toBeGreaterThan(least - 0.001));
      }),
    );
  });

  it('has a place for a hand in which nothing happened', () => {
    const { place, frameAt } = axisOf([], 0, 300);
    expect([place(0), frameAt(0.7)]).toEqual([0, 0]);
  });
});
