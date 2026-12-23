import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { chairAt, CHAIRS, chairsFor, PLACES, pointsBetween, RATIO, setChair } from './seats';

const numbers = Array.from({ length: 7 }, (_, i) => i + 2);
const chairs = fc.integer({ min: 0, max: CHAIRS - 1 });
/** Anything that taps can make of a table. */
const tables = fc.tuple(fc.constantFrom(...numbers), fc.array(fc.tuple(chairs, fc.boolean()), { maxLength: 20 })).map(([players, taps]) => taps.reduce((taken, [chair, sits]) => setChair(taken, chair, sits), chairsFor(players)));

describe('chairsFor', () => {
  it.each(numbers)('seats %i players on chairs of their own, and nobody on yours', (players) => {
    const taken = chairsFor(players);
    expect(new Set(taken).size).toBe(players - 1);
    expect(taken.every((chair) => chair > 0 && chair < CHAIRS)).toBe(true);
  });

  it('puts a single opponent on the other side', () => expect(chairsFor(2)).toEqual([4]));

  it('looks the same from the left and the right wherever that is possible', () => {
    for (const players of [2, 3, 4, 5, 6, 7, 8]) {
      const taken = chairsFor(players);
      const mirrored = taken.map((chair) => CHAIRS - chair).sort((a, b) => a - b);
      const differences = taken.filter((chair) => !mirrored.includes(chair)).length;
      expect(differences, `${players} players`).toBeLessThanOrEqual(1);
    }
  });
});

describe('setChair', () => {
  it('always leaves one to seven opponents, in order, each on one chair', async () => {
    await fc.assert(fc.property(tables, (taken) => {
      expect(taken.length).toBeGreaterThanOrEqual(1);
      expect(taken.length).toBeLessThanOrEqual(CHAIRS - 1);
      expect([...new Set(taken)].sort((a, b) => a - b)).toEqual(taken);
      expect(taken).not.toContain(0);
    }));
  });

  it('gives the same table back when nothing changes', async () => {
    await fc.assert(fc.property(tables, chairs, (taken, chair) => {
      expect(setChair(taken, chair, taken.includes(chair))).toBe(taken);
      expect(setChair(taken, 0, true)).toBe(taken);
    }));
    expect(setChair([3], 3, false)).toEqual([3]);
  });
});

describe('fingers', () => {
  const sizes = fc.integer({ min: 200, max: 640 });

  it('finds the chair under a finger at every size', async () => {
    await fc.assert(fc.property(sizes, chairs, fc.double({ min: 0, max: 20, noNaN: true }), fc.double({ min: 0, max: 6.28, noNaN: true }), (width, chair, off, angle) => {
      const height = width / RATIO;
      const { x, y } = PLACES[chair];
      expect(chairAt((x / 100) * width + off * Math.cos(angle), (y / 100) * height + off * Math.sin(angle), width, height, 25)).toBe(chair);
    }));
  });

  it('finds none in the middle of the table', async () => {
    await fc.assert(fc.property(sizes, (width) => {
      expect(chairAt(width / 2, width / RATIO / 2, width, width / RATIO, 34)).toBeNull();
    }));
  });

  it('misses no chair on the way, however fast the finger is', () => {
    // From the first opponent's chair over all others, reported only once per chair or even less often.
    const [width, height] = [330, 330 / RATIO];
    const px = (chair: number) => [(PLACES[chair].x / 100) * width, (PLACES[chair].y / 100) * height] as const;
    const passed = [1, 2, 3, 4, 5, 6].flatMap((chair) => pointsBetween(px(chair), px(chair + 1), 10)).map(([x, y]) => chairAt(x, y, width, height, 34));
    expect(new Set(passed.filter((chair) => chair !== null))).toEqual(new Set([1, 2, 3, 4, 5, 6, 7]));
  });

  it('ends every way where the finger is', async () => {
    await fc.assert(fc.property(fc.tuple(fc.nat(400), fc.nat(400)), fc.tuple(fc.nat(400), fc.nat(400)), (from, to) => {
      const way = pointsBetween(from, to, 10);
      expect(way.at(-1)).toEqual(to);
      let [x, y] = from as readonly [number, number];
      for (const [nextX, nextY] of way) {
        expect(Math.hypot(nextX - x, nextY - y)).toBeLessThan(10.001);
        [x, y] = [nextX, nextY];
      }
    }));
  });
});
