import { describe, expect, it } from 'vitest';
import { layout, modeFor, type Box, type TableLayout } from './layout';
import { BADGE, betPile, CARD_RATIO, chipRoom, heroParts, potPile, potWidth, seatParts, type CardPlaces } from './parts';
import { textSizes, WIDEST, widthOf } from './text';

/** Every region the table gets: iPhones between header and dock, tablets, windows, phones on their side, and the replayer. */
const REGIONS: readonly (readonly [number, number])[] = [
  [320, 404], [375, 389], [390, 500], [390, 609], [402, 517], [440, 599], [440, 696],
  [358, 460], [560, 420], [640, 420], [768, 860],
  [590, 334], [640, 346], [698, 346], [698, 390], [416, 270], [416, 320], [515, 331], [588, 270], [692, 270],
  // The replayer on a phone, upright and on its side, with and without the bars of the browser.
  [320, 294], [375, 344], [390, 390], [547, 308], [476, 318], [476, 268], [444, 253], [476, 230],
  [964, 556], [1100, 726], [1280, 556], [1440, 736], [1900, 1000],
  // Smaller than anything can be read at, but nothing may break.
  [195, 250], [300, 170],
];
/** So small that neighbours touch when all of them have bet everything they own. By how many px at most. */
const CRAMPED: Readonly<Record<string, number>> = { '320x294': 4, '195x250': 10 };
const PLAYERS = [2, 3, 4, 5, 6, 7, 8];
const TABLES = REGIONS.flatMap(([width, height]) => PLAYERS.map((players) => ({ width, height, players, table: layout(players, width, height) })));

/** px between two boxes, less than 0 when they overlap. */
const gap = (a: Box, b: Box): number =>
  Math.max(Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w)), Math.max(a.y - (b.y + b.h), b.y - (a.y + a.h)));

/** Upright cards: the few px by which a tilted one sticks out on both sides do not matter to anybody. */
const boxesOf = (places: CardPlaces): Box[] => places.map(({ x, y, width }) => ({ x, y, w: width, h: width * CARD_RATIO }));

/** Everything that is drawn at a seat, with the cards face down and face up. */
function drawnAt(table: TableLayout, seat: number): readonly [closed: readonly Box[], open: readonly Box[]] {
  const place = table.seats[seat];
  const onTable = (boxes: readonly Box[]): Box[] => boxes.map((box) => ({ ...box, x: box.x + place.pod.x, y: box.y + place.pod.y }));
  if (seat === 0) {
    const { plate, cards } = heroParts(table);
    const all = onTable([plate.plate, ...boxesOf(cards)]);
    return [all, all];
  }
  const { avatar, closed, open, badge, backs, faces } = seatParts(table, place);
  const size = textSizes(table).position;
  const [w, h] = [size * BADGE.w, size * BADGE.h];
  const label = { x: place.side === 'right' ? place.pod.w - badge.out - w : badge.out, y: badge.y - h, w, h };
  return [onTable([avatar, closed.plate, label, ...boxesOf(backs)]), onTable([open.plate, ...(open.aside ? [open.aside] : []), ...boxesOf(faces)])];
}

const nameOf = ({ width, height, players }: (typeof TABLES)[number]): string => `${width}x${height}, ${players} players`;

describe('layout', () => {
  it('chooses the drawing that suits the region', () => {
    expect(modeFor(390, 500)).toBe('portrait');
    expect(modeFor(768, 860)).toBe('portrait');
    expect(modeFor(698, 346)).toBe('landscape');
    expect(modeFor(1280, 556)).toBe('desktop');
    expect(modeFor(1440, 736)).toBe('desktop');
  });

  it.each(TABLES.map((entry) => [nameOf(entry), entry] as const))('keeps everything apart: %s', (_, { width, height, table }) => {
    const { board, pot, sidePots, seats } = table;
    const things: { readonly name: string; readonly boxes: readonly Box[] }[] = [
      { name: 'board', boxes: [board] },
      { name: 'pot', boxes: [pot] },
      { name: 'side pots', boxes: [sidePots] },
      ...seats.map(({ bet }, seat) => ({ name: `bet ${seat}`, boxes: [bet] })),
      ...seats.map(({ button }, seat) => ({ name: `button ${seat}`, boxes: [button] })),
      // Any of them may be face up while the others are not.
      ...seats.flatMap((_seat, seat) => drawnAt(table, seat).map((boxes) => ({ name: `seat ${seat}`, boxes }))),
    ];
    const problems = things.flatMap((a, i) =>
      things.slice(i + 1).flatMap((b) => {
        const isSame = a.name === b.name || (a.name.startsWith('button') && b.name.startsWith('button')); // there is only one button
        const space = isSame ? 0 : Math.min(...a.boxes.flatMap((box) => b.boxes.map((other) => gap(box, other))));
        return space < -(CRAMPED[`${width}x${height}`] ?? 0) ? [`${a.name} and ${b.name}: ${space.toFixed(1)}`] : [];
      }),
    );
    expect(problems).toEqual([]);
  });

  it('has room for the amounts of the highest stakes', () => {
    const rounding = 1.5;
    for (const { table } of TABLES) {
      const text = textSizes(table);
      const { pot, seats } = table;
      const amounts = [
        ...seats.map((place) => ({ box: place.bet, pile: betPile(place, WIDEST.bet, text), size: text.bet, width: text.bet * widthOf(WIDEST.bet), isMirrored: place.side === 'right' })),
        { box: pot, pile: potPile(table, WIDEST.pot, false, text), size: text.pot, width: text.pot * potWidth(WIDEST.pot), isMirrored: false },
      ];
      for (const { box, pile, size, width, isMirrored } of amounts) {
        const start = isMirrored ? box.x + box.w - pile.x - pile.size / 2 : pile.x - pile.size / 2 - box.x;
        expect(start).toBeGreaterThanOrEqual(-rounding);
        expect(start + chipRoom(box.h, size) + width).toBeLessThanOrEqual(box.w + rounding);
      }
    }
  });

  it.each(TABLES.map((entry) => [nameOf(entry), entry] as const))('stays inside the region: %s', (_, { width, height, table }) => {
    const { area, zoom, seats } = table;
    for (const { x, y, w, h } of seats.flatMap(({ bet, button }, seat) => [bet, button, ...drawnAt(table, seat).flat()])) {
      expect(area.x + x * zoom).toBeGreaterThanOrEqual(0);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(area.x + (x + w) * zoom).toBeLessThanOrEqual(width);
      expect((y + h) * zoom).toBeLessThanOrEqual(height);
    }
  });

  it('keeps cards that win away from the header, which a phone on its side does not have', () => {
    const [ring, air] = [2, 1.5];
    for (const { table } of TABLES.filter(({ table: { mode } }) => mode !== 'landscape')) {
      for (const place of table.seats.slice(1)) {
        const highest = Math.min(...seatParts(table, place).faces.map(({ y }) => place.pod.y + y));
        expect(highest).toBeGreaterThanOrEqual(ring + air);
      }
    }
  });

  it('covers neither the letter in the avatar nor a line of the plate with the position', () => {
    for (const { table } of TABLES) {
      const { caption, figure } = textSizes(table);
      for (const place of table.seats.slice(1)) {
        const { avatar, badge, closed: { plate } } = seatParts(table, place);
        const middle = avatar.y + avatar.h / 2;
        const half = avatar.h * 0.165; // of a capital letter in the kit's avatar
        expect(middle - half - badge.y).toBeGreaterThanOrEqual(1);
        const lines = 1.1 * caption + 1.5 * table.seatScale + figure; // as in felt.css
        const letters = plate.y + (plate.h - lines) / 2 + 0.19 * caption; // a capital letter is lower than its line
        expect(letters - badge.y).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('puts the player at the bottom and everybody else clockwise around the table', () => {
    for (const { players, table } of TABLES) {
      expect(table.seats).toHaveLength(players);
      const { board } = table;
      const turns = table.seats.map(({ pod }) => {
        const [x, y] = [pod.x + pod.w / 2 - (board.x + board.w / 2), pod.y + pod.h / 2 - (board.y + board.h / 2)];
        return (Math.atan2(-x, y) + 2 * Math.PI + 0.1) % (2 * Math.PI); // 0.1 is down, then to the left
      });
      expect(turns[0]).toBeCloseTo(0.1, 1);
      expect([...turns].sort((a, b) => a - b)).toEqual(turns);
    }
  });

  it('never puts a seat beside the board on an upright phone, where five cards need all the width', () => {
    for (const { table } of TABLES.filter(({ table: { mode } }) => mode === 'portrait')) {
      for (const { pod } of table.seats) expect(Math.max(pod.y - (table.board.y + table.board.h), table.board.y - (pod.y + pod.h))).toBeGreaterThanOrEqual(-table.scale);
    }
  });

  it('is the same on both sides', () => {
    for (const { table } of TABLES) {
      const { seats, area } = table;
      for (const [i, { pod, bet }] of seats.entries()) {
        const other = seats[(seats.length - i) % seats.length];
        expect(Math.abs(pod.x + pod.w + other.pod.x - area.w)).toBeLessThanOrEqual(2);
        expect(pod.y).toBe(other.pod.y);
        expect(bet.y).toBe(other.bet.y);
      }
    }
  });
});
