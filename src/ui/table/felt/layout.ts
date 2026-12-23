/**
 * Where everything on the table goes: 2 to 8 seats on an upright phone, on a
 * desktop and on a phone on its side. Nothing at the table is placed in any other
 * way, and nothing overlaps (layout.test.ts tries every size we care about).
 *
 * Sizes are drawn for one region per mode and grow and shrink together, down to
 * where names could no longer be read. From there on only the cards and the table
 * give way. Places are percentages of the region, so the table uses all the room it
 * gets.
 */
import { chipRoom, handWidth, potWidth } from './parts';
import { textSizes, WIDEST, widthOf } from './text';

export type Mode = 'portrait' | 'desktop' | 'landscape';

/** In px, `x` and `y` are the top left corner. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface RoundBox extends Box {
  readonly radius: number;
}

/** Where a seat is on the table, seen from the player. */
export type Side = 'hero' | 'left' | 'top' | 'right';

export interface SeatPlace {
  readonly side: Side;
  /** Avatar and plate, or the hero's cards and plate. */
  readonly pod: Box;
  readonly bet: Box;
  readonly button: Box;
}

export interface TableLayout {
  readonly mode: Mode;
  /** 1 is the size everything was drawn at. This one is for the cards and the table. */
  readonly scale: number;
  /** For seats, chips and all text. In a small region it is larger than `scale`. */
  readonly seatScale: number;
  /** The part of the region the table uses, in the middle of it. Everything below is measured from its corner. */
  readonly area: Box;
  /** Where not even that is enough, the finished picture is shrunk as a whole. Otherwise 1. */
  readonly zoom: number;
  /** Seat 0 is the hero at the bottom, the others follow clockwise from the hero's left. */
  readonly seats: readonly SeatPlace[];
  readonly board: Box;
  readonly pot: Box;
  readonly sidePots: Box;
  readonly rail: RoundBox;
  readonly felt: RoundBox;
}

type Size = Pick<Box, 'w' | 'h'>;

/** Kinds of places at the table. They differ in where bets and the dealer button go. Drawn for the left side. */
type Slot = 'hero' | 'top' | 'topPair' | 'closePair' | 'closeSide' | 'side' | 'lowerSide';

/** x and y in percent of the region, for the middle of the seat. */
type Spot = readonly [x: number, y: number, slot: Slot];

interface Seat {
  readonly x: number;
  readonly y: number;
  readonly slot: Slot;
  readonly mirrored: boolean;
}

/** From the middle of the seat. */
interface Offsets {
  /** x: where the chips begin, and the amount goes on from there to the middle of the table. A seat that is in the middle itself has both centred. */
  readonly bet: readonly [x: number, y: number];
  /** To the middle of the dealer button. It lies beside the plate, and x counts from the edge of the cards for the player. */
  readonly button: readonly [x: number, y: number];
}

interface Spec {
  readonly drawn: Size;
  /** The part of `drawn` that seats, chips and text take up. They never get smaller than this scale. */
  readonly fixed: Size & { readonly scale: number };
  /** Smallest and largest scale of everything else. */
  readonly limits: readonly [number, number];
  /** Wider than this times the height, the table stays in the middle. */
  readonly widest: number;
  /**
   * `rise`: how far cards that are face up stand out above the seat, and what they need between themselves and the
   * header for the ring they get when they win. On a phone on its side the position stands out further than they do.
   * `out`: how far it does so at the side.
   */
  readonly seat: Size & { readonly rise: number; readonly out: number };
  /** `y` in percent of the region, `fixed` as above. */
  readonly hero: Size & { readonly y: number; readonly fixed: Size };
  /** `lower`: `y` for a number of players whose bets take two rows above the board. */
  readonly board: Size & { readonly y: number; readonly lower?: Readonly<Partial<Record<number, number>>> };
  /** Above and below the board, `gap` px away from it. */
  readonly pot: { readonly h: number; readonly gap: number };
  readonly sidePots: Size & { readonly gap: number };
  /** Height of a stack of chips. */
  readonly bet: number;
  readonly button: number;
  /** Everybody but the hero, by number of players. */
  readonly seats: Readonly<Record<number, readonly Seat[]>>;
  readonly offsets: Partial<Readonly<Record<Slot, Offsets>>>;
  /** Distance from the sides, thickness; top and bottom in percent; `round`: corner radius as a share of the largest possible. */
  readonly rail: { readonly inset: number; readonly thick: number; readonly top: number; readonly bottom: number; readonly round: number };
}

const onLeft = ([x, y, slot]: Spot): Seat => ({ x, y, slot, mirrored: false });
const onRight = ([x, y, slot]: Spot): Seat => ({ x: 100 - x, y, slot, mirrored: true });

/** One seat at the top. */
const single = (y: number): readonly Seat[] => [onLeft([50, y, 'top'])];
/** Two seats at the top. */
const pair = (x: number, y: number, slot: Slot = 'topPair'): readonly Seat[] => [onLeft([x, y, slot]), onRight([x, y, slot])];
/** The seats on the left from the bottom up, then the top, then the same seats down the right side. */
const around = (left: readonly Spot[], top: readonly Seat[] = []): readonly Seat[] => [...left.map(onLeft), ...top, ...[...left].reverse().map(onRight)];

const SPECS: Readonly<Record<Mode, Spec>> = {
  portrait: {
    drawn: { w: 390, h: 500 },
    // The rows are far enough apart for seats that do not shrink with them.
    fixed: { w: 0, h: 0, scale: 0.74 },
    limits: [0.58, 1.9],
    widest: 1.1,
    seat: { w: 76, h: 66, rise: 20, out: 0 },
    hero: { w: 160, h: 114, y: 87.8, fixed: { w: 160, h: 30 } },
    board: { w: 266, h: 70, y: 41, lower: { 7: 45 } },
    pot: { h: 22, gap: 4 },
    sidePots: { w: 190, h: 18, gap: 4 },
    bet: 20,
    button: 20,
    // Side seats never sit level with the board: five readable cards leave no room for them.
    seats: {
      2: single(11),
      3: pair(23, 12),
      4: around([[10.8, 60, 'side']], single(11)),
      5: around([[10.8, 62, 'side']], pair(23, 12)),
      6: around([[10.8, 65, 'side'], [10.8, 25, 'side']], single(11)),
      7: around([[10.8, 66, 'side'], [10.8, 26, 'closeSide']], pair(31, 11, 'closePair')),
      8: around([[10.3, 81.5, 'lowerSide'], [10.3, 59.5, 'side'], [10.3, 25, 'side']], single(11)),
    },
    offsets: {
      hero: { bet: [0, -78.5], button: [19, -45] },
      top: { bet: [0, 48], button: [52, 23] },
      topPair: { bet: [-4, 46], button: [52, 23] },
      closePair: { bet: [-20, 45], button: [52, 23] },
      closeSide: { bet: [43, 11], button: [52, -9.5] },
      side: { bet: [43, 0], button: [52, 23] },
      lowerSide: { bet: [35, -48], button: [52, -22] },
    },
    rail: { inset: 24, thick: 11, top: 11, bottom: 90, round: 0.92 },
  },
  desktop: {
    drawn: { w: 1000, h: 620 },
    fixed: { w: 0, h: 0, scale: 0.6 },
    limits: [0.6, 1.5],
    widest: 1.62,
    seat: { w: 128, h: 92, rise: 30, out: 0 },
    hero: { w: 212, h: 150, y: 87, fixed: { w: 212, h: 40 } },
    board: { w: 392, h: 101, y: 43 },
    pot: { h: 32, gap: 8.5 },
    sidePots: { w: 280, h: 26, gap: 8.5 },
    bet: 28,
    button: 28,
    seats: {
      2: single(12),
      3: pair(19, 19),
      4: around([[7.6, 47, 'side']], single(12)),
      5: around([[8.5, 61, 'side']], pair(28, 13)),
      6: around([[10, 68, 'side'], [13, 24, 'topPair']], single(12)),
      7: around([[13, 73, 'side'], [8, 35, 'side']], pair(33, 12)),
      8: around([[20, 80, 'lowerSide'], [7.6, 48, 'side'], [20, 15, 'topPair']], single(12)),
    },
    offsets: {
      hero: { bet: [0, -97], button: [23, -46] },
      top: { bet: [0, 68], button: [86, 34] },
      topPair: { bet: [42, 66], button: [86, 34] },
      side: { bet: [74, 0], button: [86, 34] },
      lowerSide: { bet: [72, -48], button: [86, 6] },
    },
    rail: { inset: 70, thick: 18, top: 12, bottom: 82, round: 1 },
  },
  landscape: {
    drawn: { w: 590, h: 330 },
    fixed: { w: 324, h: 180, scale: 0.8 },
    limits: [0.55, 1.5],
    widest: 2.05,
    seat: { w: 92, h: 36, rise: 16, out: 6 },
    hero: { w: 190, h: 104, y: 83.6, fixed: { w: 190, h: 24 } },
    board: { w: 266, h: 70, y: 43 },
    pot: { h: 20, gap: 4 },
    sidePots: { w: 170, h: 16, gap: 3 },
    bet: 18,
    button: 18,
    seats: {
      2: single(9.5),
      3: pair(20, 12),
      4: around([[8.6, 59, 'side']], single(9.5)),
      5: around([[8.6, 60, 'side']], pair(26, 9.5)),
      6: around([[9.5, 68, 'side'], [9.5, 24, 'side']], single(9.5)),
      7: around([[11, 76, 'side'], [8.6, 29, 'side']], pair(31, 9.5)),
      8: around([[17, 88, 'lowerSide'], [8.6, 59, 'side'], [9.5, 24, 'side']], single(9.5)),
    },
    offsets: {
      hero: { bet: [0, -64], button: [18, -34] },
      top: { bet: [0, 32], button: [58, 21] },
      topPair: { bet: [-33, 32], button: [58, 21] },
      side: { bet: [50, 0], button: [58, 21] },
      lowerSide: { bet: [50, -14], button: [60, 9] },
    },
    rail: { inset: 44, thick: 9, top: 10, bottom: 86, round: 1 },
  },
};

const HERO: Omit<Seat, 'y'> = { x: 50, slot: 'hero', mirrored: false };

/** From this share of its drawing size on, the roomy desktop table reads better than the compact one. */
const ROOMY = 0.7;

export function modeFor(width: number, height: number): Mode {
  if (width < SPECS.portrait.widest * height) return 'portrait';
  return plainScale(SPECS.desktop, width, height) >= ROOMY ? 'desktop' : 'landscape';
}

const plainScale = ({ drawn }: Spec, width: number, height: number): number => Math.min(width / drawn.w, height / drawn.h);

/** The scale for cards and table where seats and text do not get any smaller: what is left of the region has to do. */
const scaleBeside = ({ drawn, fixed }: Spec, width: number, height: number): number =>
  Math.min((width - fixed.w * fixed.scale) / (drawn.w - fixed.w), (height - fixed.h * fixed.scale) / (drawn.h - fixed.h));

const within = (low: number, value: number, high: number): number => Math.min(high, Math.max(low, value));

/** `width` and `height` of the region between header and dock, or of wherever else the table is shown. */
export function layout(players: number, width: number, height: number): TableLayout {
  const mode = modeFor(width, height);
  const spec = SPECS[mode];
  const [smallest, largest] = spec.limits;
  const readable = spec.fixed.scale;
  const plain = plainScale(spec, width, height);
  const wanted = plain < readable ? scaleBeside(spec, width, height) : Math.min(plain, largest);
  // With even smaller cards nobody would see anything. Then text has to shrink as well.
  const isTiny = wanted < smallest;
  const zoom = isTiny ? plain / readable : 1;
  const scale = isTiny ? readable : wanted;
  const seatScale = Math.max(readable, scale);
  const text = textSizes({ mode, seatScale });
  const area = { w: Math.min(width, spec.widest * height) / zoom, h: height / zoom };

  const across = (percent: number): number => (percent * area.w) / 100;
  const down = (percent: number): number => (percent * area.h) / 100;
  // Whole px, or edges and small text would be blurred.
  const placed = (cx: number, cy: number, { w, h }: Size): Box => ({ x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) });
  const box = (cx: number, cy: number, { w, h }: Size, by = seatScale): Box => placed(cx, cy, { w: w * by, h: h * by });
  const betSize = { w: chipRoom(spec.bet * seatScale, text.bet) + text.bet * widthOf(WIDEST.bet), h: spec.bet * seatScale };
  const buttonSize = { w: spec.button * seatScale, h: spec.button * seatScale };

  const seats = [{ ...HERO, y: spec.hero.y }, ...spec.seats[players]].map(({ x, y, slot, mirrored }): SeatPlace => {
    const { bet, button } = spec.offsets[slot] ?? { bet: [0, 0], button: [0, 0] };
    const isHero = slot === 'hero';
    const isMiddle = isHero || slot === 'top';
    const inwards = mirrored ? -1 : 1;
    const towards = inwards * seatScale;
    const { w, h, fixed } = isHero ? spec.hero : { ...spec.seat, fixed: spec.seat };
    const size = { w: fixed.w * seatScale + (w - fixed.w) * scale, h: fixed.h * seatScale + (h - fixed.h) * scale };
    const rise = isHero ? 0 : Math.round(spec.seat.rise * seatScale);
    // Seats that did not shrink with the region stay inside it all the same.
    const side = size.w / 2 + spec.seat.out * seatScale;
    const cx = within(side, across(x), area.w - side);
    const cy = within(size.h / 2 + rise, down(y), area.h - size.h / 2);
    const middleOfBet = cx + bet[0] * towards + (isMiddle ? 0 : (inwards * betSize.w) / 2);
    const besideCards = isHero ? (handWidth(mode) * scale) / 2 : 0;
    return {
      side: isHero ? 'hero' : isMiddle ? 'top' : mirrored ? 'right' : 'left',
      pod: placed(cx, cy, size),
      bet: placed(middleOfBet, cy + bet[1] * seatScale, betSize),
      button: placed(cx + besideCards + button[0] * towards, cy + button[1] * seatScale, buttonSize),
    };
  });

  // The board leaves room for the pot under a seat at the top, and for the side pots above the player's cards.
  const half = (spec.board.h * scale) / 2;
  const potSize = { w: chipRoom(spec.pot.h * seatScale, text.pot) + text.pot * potWidth(WIDEST.pot), h: spec.pot.h * seatScale };
  const roomFor = ({ h, gap }: Spec['pot']): number => half + (h + gap) * seatScale;
  const above = Math.max(0, ...seats.filter(({ side }) => side === 'top').map(({ pod }) => pod.y + pod.h));
  const middle = within(above + roomFor(spec.pot), down(spec.board.lower?.[players] ?? spec.board.y), seats[0].pod.y - roomFor(spec.sidePots));
  /** From the middle of the board to that of what stands above or below it. */
  const away = (thing: Spec['pot']): number => roomFor(thing) - (thing.h * seatScale) / 2;
  const rail = railOf(spec, area, scale);
  const thick = Math.round(spec.rail.thick * scale);
  return {
    mode,
    scale,
    seatScale,
    area: { ...area, x: (width - area.w * zoom) / 2, y: 0 },
    zoom,
    seats,
    board: box(across(50), middle, spec.board, scale),
    pot: placed(across(50), middle - away(spec.pot), potSize),
    sidePots: box(across(50), middle + away(spec.sidePots), spec.sidePots),
    rail,
    felt: { x: rail.x + thick, y: rail.y + thick, w: rail.w - 2 * thick, h: rail.h - 2 * thick, radius: rail.radius - thick },
  };
}

function railOf({ rail }: Spec, area: Size, scale: number): RoundBox {
  const x = Math.round(rail.inset * scale);
  const y = Math.round((rail.top * area.h) / 100);
  const w = Math.round(area.w) - 2 * x;
  const h = Math.round((rail.bottom * area.h) / 100) - y;
  return { x, y, w, h, radius: Math.round((rail.round * Math.min(w, h)) / 2) };
}
