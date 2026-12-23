import { describe, expect, it } from 'vitest';
import { tableFormats } from './amounts';
import { layout } from './layout';
import { heroParts, seatParts } from './parts';
import { fitted, hasRoomFor, textSizes, widthOf } from './text';

const SMALL_PHONE = layout(6, 320, 404);
const PHONE = layout(6, 390, 500);

describe('text at the table', () => {
  it.each([
    ['at the table', [[320, 404], [390, 500], [698, 346], [692, 270], [416, 270], [1280, 556], [1900, 1000]]],
    ['in the replayer', [[320, 294], [375, 344], [390, 390], [476, 318], [476, 268], [444, 253], [476, 230], [784, 540]]],
  ])('is never smaller than 11 px on screen, the position badge never smaller than 10: %s', (_, regions) => {
    for (const [width, height] of regions) {
      const table = layout(8, width, height);
      const { position, ...others } = textSizes(table);
      expect(position * table.zoom).toBeGreaterThanOrEqual(10);
      for (const size of Object.values(others)) expect(size * table.zoom).toBeGreaterThanOrEqual(11);
    }
  });

  it('fits the largest stack into the smallest plate', () => {
    for (const amount of ['$20,000', '+$20,000', '1,000.0', 'All-in']) {
      for (const table of [SMALL_PHONE, PHONE]) {
        const { w } = seatParts(table, table.seats[1]).closed.plate;
        expect(widthOf(amount) * fitted(widthOf(amount), textSizes(table).figure, w - 10)).toBeLessThanOrEqual(w - 8);
      }
    }
  });

  it('leaves the player’s own stack the room beside his position', () => {
    for (const table of [SMALL_PHONE, PHONE, layout(6, 320, 294), layout(6, 444, 253)]) {
      const { room } = heroParts(table).plate;
      expect(widthOf('$20,000') * fitted(widthOf('$20,000'), textSizes(table).figure, room)).toBeLessThanOrEqual(room);
      expect(widthOf('1,000.0', true) * fitted(widthOf('1,000.0', true), textSizes(table).figure, room)).toBeLessThanOrEqual(room);
    }
  });

  it('gives up the position in the plate before the amount gets smaller', () => {
    const sizes = textSizes(PHONE);
    expect(['BTN', 'UTG+1'].map((position) => hasRoomFor('85.0', position, sizes, 66))).toEqual([true, true]);
    expect(['BTN', 'UTG+1'].map((position) => hasRoomFor('100.0', position, sizes, 66))).toEqual([true, false]);
    expect(hasRoomFor('$20,000', 'BTN', sizes, 66)).toBe(false);
  });
});

describe('amounts at the table', () => {
  const inBlinds = tableFormats({ units: 'bb', bb: 200 });
  const inDollars = tableFormats({ units: 'money', bb: 200 });

  it('keeps one decimal in stacks, and only the needed one in bets', () => {
    expect([inBlinds.stack(20_000), inBlinds.bet(20_000), inBlinds.bet(500)]).toEqual(['100.0', '100', '2.5']);
    expect(inBlinds.won(6600)).toBe('+33');
    expect(inBlinds.unit).toBe('bb');
  });

  it('rounds the parts of a pot so that they add up to all of it', () => {
    // 44.44 + 22.24 + 22.24 = 88.92 blinds: one by one the parts would be rounded to 88.8.
    expect(inBlinds.bet(8888 + 4448 + 4448)).toBe('88.9');
    expect(inBlinds.parts([8888, 4448, 4448])).toEqual(['44.4', '22.3', '22.2']);
    expect(inDollars.parts([99_950, 40_075])).toEqual(['$999', '$401']);
    expect(inDollars.bet(99_950 + 40_075)).toBe('$1,400');
    expect(inDollars.parts([5025, 1050])).toEqual(['$50.25', '$10.50']);
  });

  it('counts cents only as long as they matter', () => {
    expect([inDollars.stack(19_950), inDollars.stack(1_234_567), inDollars.won(660_050)]).toEqual(['$199.50', '$12,346', '+$6,601']);
    expect(inDollars.unit).toBeNull();
  });
});
