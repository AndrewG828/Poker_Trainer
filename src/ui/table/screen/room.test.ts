import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { roomFor } from './room';

/** Measured on the real screen. */
const SMALL = { x: 0, y: 44, width: 375, height: 389 };
const PHONE = { x: 0, y: 44, width: 390, height: 500 };
const SIDEWAYS = { x: 0, y: 0, width: 692, height: 340 };
const DESKTOP = { x: 0, y: 44, width: 848, height: 542 };

describe('room for the coach', () => {
  it('leaves the table alone when the board is in sight anyway', () => {
    expect(roomFor({ x: 8, y: 307 }, PHONE, 240)).toEqual({ scale: 1, x: 0, y: 0 });
    expect(roomFor({ x: 8, y: 289 }, PHONE, 240)).toEqual({ scale: 1, x: 0, y: 0 }); // 5px of air are enough
    expect(roomFor({ x: 848, y: 161 }, DESKTOP, 279)).toEqual({ scale: 1, x: 0, y: 0 });
  });

  it('draws the table together above a card that would lie on the board', () => {
    const { scale, x, y } = roomFor({ x: 8, y: 178 }, SMALL, 187);
    expect(44 + 187 * scale).toBeCloseTo(168);
    expect(x + (375 * scale) / 2).toBeCloseTo(375 / 2);
    expect(y).toBe(0);
  });

  it('lets it stand beside a card that is as high as the screen', () => {
    const { scale, x, y } = roomFor({ x: 478, y: 6 }, SIDEWAYS, 182);
    expect(692 * scale).toBeCloseTo(478);
    expect(x).toBe(0);
    expect(y + (340 * scale) / 2).toBeCloseTo(170);
  });

  it('gives way on a tall screen too, where a little of the table is more than the air', () => {
    const { scale } = roomFor({ x: 8, y: 443 }, { x: 0, y: 44, width: 700, height: 800 }, 400);
    expect(44 + 400 * scale).toBeLessThanOrEqual(443);
  });

  it('does not grow again while the card is there', () => {
    expect(roomFor({ x: 8, y: 307 }, PHONE, 240, 0.8).scale).toBe(0.8);
    expect(roomFor({ x: 8, y: 178 }, SMALL, 187, 0.9).scale).toBeLessThan(0.9);
  });

  it('never lets the card touch the board', async () => {
    const card = fc.record({ x: fc.integer({ min: 0, max: 900 }), y: fc.integer({ min: 60, max: 900 }) });
    const table = fc.record({ x: fc.integer({ min: 0, max: 59 }), y: fc.constantFrom(0, 44), width: fc.integer({ min: 320, max: 1000 }), height: fc.integer({ min: 260, max: 800 }) });
    await fc.assert(
      fc.property(card, table, fc.double({ min: 0.3, max: 0.7, noNaN: true }), (at, box, share) => {
        const end = box.height * share;
        const { scale, x, y } = roomFor(at, box, end);
        const isAbove = box.y + y + end * scale <= at.y;
        const isBeside = box.x + x + box.width * scale <= at.x + 0.03 * box.width;
        return isAbove || isBeside;
      }),
    );
  });
});
