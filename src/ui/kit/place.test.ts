import { assert, constantFrom, integer, property, record } from 'fast-check';
import { describe, expect, it } from 'vitest';
import { placePopover } from './place';
import type { PopoverAlign } from './place';

const phone = { width: 390, height: 664 };
const button = (left: number, top: number, size = 44) => ({ left, right: left + size, top, bottom: top + size });

describe('placePopover', () => {
  it('hangs under a button in the top corner, with the edges in line', () => {
    expect(placePopover(button(330, 12), phone, 250)).toMatchObject({ left: 124, top: 64, bottom: null, width: 250 });
    expect(placePopover(button(16, 12), phone, 250)).toMatchObject({ left: 16, top: 64 });
  });

  it('opens upwards from the bottom of the screen', () => {
    const place = placePopover(button(170, 600), phone, 250);
    expect(place).toMatchObject({ top: null, bottom: 72 });
    expect(place.maxHeight).toBe(580);
  });

  it('follows an explicit alignment', () => {
    const at = (align: PopoverAlign) => placePopover(button(300, 100), { width: 1280, height: 800 }, 200, align).left;
    expect([at('start'), at('center'), at('end')]).toEqual([300, 222, 144]);
  });

  it('never leaves the screen, and always grows out of the button', async () => {
    const view = record({ width: integer({ min: 320, max: 1600 }), height: integer({ min: 480, max: 1200 }) });
    const share = integer({ min: 0, max: 1000 });
    await assert(
      property(view, share, share, integer({ min: 160, max: 420 }), constantFrom<PopoverAlign>('auto', 'start', 'center', 'end'), (screen, x, y, wanted, align) => {
        const anchor = button((x / 1000) * (screen.width - 44), (y / 1000) * (screen.height - 44));
        const { left, width, top, bottom, maxHeight, originX } = placePopover(anchor, screen, wanted, align);
        expect(left).toBeGreaterThanOrEqual(12);
        expect(left + width).toBeLessThanOrEqual(screen.width - 12);
        expect((top === null) !== (bottom === null)).toBe(true);
        expect((top ?? bottom ?? 0) + maxHeight).toBeLessThanOrEqual(screen.height - 12 + 1e-6);
        expect(originX).toBeGreaterThanOrEqual(16);
        expect(originX).toBeLessThanOrEqual(width - 16);
      }),
    );
  });
});
