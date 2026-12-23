/**
 * What a seat is made of. Everything is in px from the top left corner of the
 * seat's pod (layout.ts), drawn for the left side of the table and mirrored for
 * the right one, so that cards always lie on the side of the table and the
 * position badge on the outer edge.
 */
import type { Box, Mode, SeatPlace, TableLayout } from './layout';
import { textSizes, widthOf, type TextSizes } from './text';

export interface CardPlace {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  /** Degrees. */
  readonly tilt: number;
}

export type CardPlaces = readonly [CardPlace, CardPlace];

/** Where the two lines about a player stand. */
export interface PlateSpot {
  readonly plate: Box;
  /** The plate has room for one line. Then the second one stands beside the first, or in `aside`. */
  readonly isRow: boolean;
  /** Outside the plate. */
  readonly aside: Box | null;
  /** px for the second line, where it has one for itself. */
  readonly room: number;
}

/** The position badge covers a part of the avatar, but never the letter in it. Where its text cannot get any smaller it grows upwards. */
interface BadgeSpot {
  /** From the outer edge of the pod. */
  readonly out: number;
  /** Its lower edge, above the letter. */
  readonly y: number;
}

export interface SeatParts {
  readonly avatar: Box;
  /** With the cards face down, and under cards that are turned up. */
  readonly closed: PlateSpot;
  readonly open: PlateSpot;
  readonly badge: BadgeSpot;
  /** Two cards face down beside the avatar, and turned up over it. */
  readonly backs: CardPlaces;
  readonly faces: CardPlaces;
}

export interface HeroParts {
  readonly plate: PlateSpot;
  readonly cards: CardPlaces;
}

/** Two cards side by side: the second one lies `step` further right. */
interface PairSpec {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly step: number;
  readonly tilt: number;
}

interface PodSpec {
  readonly avatar: Box;
  readonly plate: Box;
  /** Under open cards. */
  readonly strip?: Box;
  readonly aside?: Box;
  readonly badge: BadgeSpot;
  readonly backs: PairSpec;
  readonly faces: PairSpec;
  /** The player's cards stand in the middle of the pod, and the plate under them. */
  readonly hero: { readonly plateHeight: number; readonly cards: Omit<PairSpec, 'x' | 'y'>; readonly isRow?: boolean };
}

const PODS: Readonly<Record<Mode, PodSpec>> = {
  portrait: {
    avatar: { x: 16, y: 0, w: 44, h: 44 },
    plate: { x: 0, y: 36, w: 76, h: 30 },
    badge: { out: 0, y: 13 },
    backs: { x: 50, y: 3, width: 19, step: 8, tilt: 8 },
    faces: { x: 4.5, y: -15, width: 40, step: 27, tilt: 0 },
    hero: { plateHeight: 30, cards: { width: 64, step: 50, tilt: 3 } },
  },
  desktop: {
    avatar: { x: 34, y: 0, w: 60, h: 60 },
    plate: { x: 0, y: 48, w: 128, h: 44 },
    badge: { out: 16, y: 17 },
    backs: { x: 80, y: 3, width: 28, step: 12, tilt: 8 },
    faces: { x: 16, y: -23, width: 56, step: 40, tilt: 0 },
    hero: { plateHeight: 40, cards: { width: 84, step: 66, tilt: 3 } },
  },
  // A phone on its side has no height to give away: the plate stands beside the avatar, and open cards leave one line.
  landscape: {
    avatar: { x: 0, y: 3, w: 30, h: 30 },
    plate: { x: 23, y: 2, w: 69, h: 32 },
    strip: { x: 0, y: 20, w: 92, h: 16 },
    // Higher than the bet beside it, so that a long amount may stand out.
    aside: { x: 62, y: -6, w: 33, h: 14 },
    // No lower, or a long one would cover the first line of the plate.
    badge: { out: -4, y: 4.5 },
    backs: { x: 66, y: -11, width: 17, step: 8, tilt: 8 },
    faces: { x: 0, y: -12, width: 34, step: 23, tilt: 0 },
    hero: { plateHeight: 24, cards: { width: 60, step: 48, tilt: 3 }, isRow: true },
  },
};

/** px a plate needs for two lines of text, however small the table is. */
const TWO_LINES = 28;
/** Free space on both sides of a line. */
const MARGIN = 5;

/** A position in its badge, in em. The widest one is "UTG+1". */
export const BADGE = { w: 4.1, h: 1.5 };
/** What the badge leaves free around itself in the player's plate, together with the round end on the other side. The same as in felt.css. */
const AROUND_BADGE = 22;

const scaled = ({ x, y, w, h }: Box, scale: number): Box => ({
  x: Math.round(x * scale),
  y: Math.round(y * scale),
  w: Math.round(w * scale),
  h: Math.round(h * scale),
});

/** Grows upwards when the text would not fit. */
const roomy = (box: Box): Box => {
  const more = Math.max(0, TWO_LINES - box.h);
  return { ...box, y: box.y - more, h: box.h + more };
};

const pairOf = ({ x, y, width, step, tilt }: PairSpec, scale: number, up = 0): CardPlaces => {
  const card = (from: number, turn: number): CardPlace => ({ x: Math.round(from * scale), y: Math.round(y * scale) + up, width: Math.round(width * scale), tilt: turn });
  return [card(x, -tilt), card(x + step, tilt)];
};

export function seatParts({ mode, seatScale: scale }: Pick<TableLayout, 'mode' | 'seatScale'>, { side, pod }: Pick<SeatPlace, 'side' | 'pod'>): SeatParts {
  const spec = PODS[mode];
  const isRight = side === 'right';
  const mirrored = (box: Box): Box => (isRight ? { ...box, x: pod.w - box.x - box.w } : box);
  /** Cards change places when they are mirrored: the one on the left is always drawn first. */
  const mirroredPair = ([a, b]: CardPlaces): CardPlaces =>
    isRight ? [{ ...b, x: pod.w - b.x - b.width, tilt: a.tilt }, { ...a, x: pod.w - a.x - a.width, tilt: b.tilt }] : [a, b];

  const plate = roomy(scaled(spec.plate, scale));
  // A plate that had to grow would hide more of the avatar, so that moves up with it.
  const up = plate.y - Math.round(spec.plate.y * scale);
  const avatar = scaled(spec.avatar, scale);
  const closed: PlateSpot = { plate: mirrored(plate), isRow: false, aside: null, room: plate.w - 2 * MARGIN };
  const aside = spec.aside && mirrored(scaled(spec.aside, scale));
  return {
    avatar: mirrored({ ...avatar, y: avatar.y + up }),
    closed,
    open: spec.strip && aside ? { plate: mirrored(scaled(spec.strip, scale)), isRow: true, aside, room: aside.w } : closed,
    badge: { out: Math.round(spec.badge.out * scale), y: Math.round(spec.badge.y * scale) + up },
    backs: mirroredPair(pairOf(spec.backs, scale, up)),
    faces: mirroredPair(pairOf(spec.faces, scale)),
  };
}

/** px at scale 1 for the two cards of the player. */
export const handWidth = (mode: Mode): number => PODS[mode].hero.cards.step + PODS[mode].hero.cards.width;

export function heroParts(table: Pick<TableLayout, 'mode' | 'scale' | 'seatScale' | 'seats'>): HeroParts {
  const { mode, scale, seatScale, seats } = table;
  const { plateHeight, cards, isRow = false } = PODS[mode].hero;
  const { w, h } = seats[0].pod;
  const height = Math.round(plateHeight * seatScale);
  const plate = { x: 0, y: h - height, w, h: height };
  return {
    plate: { plate: isRow ? plate : roomy(plate), isRow, aside: null, room: w - AROUND_BADGE * seatScale - BADGE.w * textSizes(table).position },
    cards: pairOf({ ...cards, x: (w / scale - handWidth(mode)) / 2, y: 0 }, scale),
  };
}

/** Height of a playing card as a multiple of its width. */
export const CARD_RATIO = 1.4;

/** The five places of the board, from its own corner. */
export function boardPlaces({ w, h }: Box): readonly CardPlace[] {
  const width = Math.round(h / CARD_RATIO);
  return [0, 1, 2, 3, 4].map((i) => ({ x: Math.round((i * (w - width)) / 4), y: 0, width, tilt: 0 }));
}

/** Width of a disc, for five of them to fit into a stack of this height. */
export const discSize = (height: number): number => Math.round(height * 0.8);

/** em between chips and the amount beside them, the same as in felt.css. */
const PILE_GAP = 0.32;
/** em for the word before the amount of the pot. */
const POT_WORD = 1.8;

/** Where a stack of chips stands, and how wide it is. */
export interface PilePlace {
  /** Middle of its foot. */
  readonly x: number;
  readonly y: number;
  readonly size: number;
}

/** px that a stack of chips of this height takes beside a text of this size. */
export const chipRoom = (height: number, size: number): number => discSize(height) + PILE_GAP * size;

/** em for the label of the pot. */
export const potWidth = (amount: string, hasUnit = false): number => POT_WORD + widthOf(amount, hasUnit);

const standing = ({ y, h }: Box, x: number): PilePlace => ({ x, y: y + h, size: discSize(h) });
/** Chips and text stand side by side in the middle of the box. `width`: of the text, in px. */
const beside = (box: Box, width: number, size: number): PilePlace => standing(box, box.x + box.w / 2 - (PILE_GAP * size + width) / 2);

/** The chips in front of a player. `amount` is the text beside them. */
export function betPile({ side, bet }: SeatPlace, amount: string, { bet: size }: TextSizes): PilePlace {
  if (side === 'left') return standing(bet, bet.x + discSize(bet.h) / 2);
  if (side === 'right') return standing(bet, bet.x + bet.w - discSize(bet.h) / 2);
  return beside(bet, size * widthOf(amount), size);
}

/** The chips in the middle, beside "Pot 39 bb". */
export function potPile({ pot }: Pick<TableLayout, 'pot'>, amount: string, hasUnit: boolean, { pot: size }: TextSizes): PilePlace {
  return beside(pot, size * potWidth(amount, hasUnit), size);
}
