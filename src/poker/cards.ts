/**
 * Cards, two-card combinations and the 13×13 grid of starting hands, plus the
 * random numbers to deal them with. The numbering is the one the solver uses
 * (engine/src/cards.rs), so indexes can cross over without translation.
 */
import type { Card, Hole } from './types';

export const RANKS = '23456789TJQKA';
export const SUITS = 'cdhs';

export const CARD_COUNT = 52;
export const COMBO_COUNT = 1326;
export const CLASS_COUNT = 169;

export const rankOf = (card: Card): number => card >> 2;
export const suitOf = (card: Card): number => card & 3;

/** "Ah" */
export const cardName = (card: Card): string => RANKS.charAt(rankOf(card)) + SUITS.charAt(suitOf(card));

export function parseCard(text: string): Card {
  const rank = RANKS.indexOf(text.charAt(0).toUpperCase());
  const suit = SUITS.indexOf(text.charAt(1).toLowerCase());
  if (text.length !== 2 || rank < 0 || suit < 0) throw new Error(`Not a card: "${text}"`);
  return rank * 4 + suit;
}

/** Reads "Ah Kd 7c" as well as "AhKd7c". */
export function parseCards(text: string): Card[] {
  const packed = text.replace(/[\s,]+/g, '');
  const cards: Card[] = [];
  for (let i = 0; i < packed.length; i += 2) cards.push(parseCard(packed.slice(i, i + 2)));
  return cards;
}

/* ------------------------------------------------------------------ */
/* Combinations: every unordered pair of cards, 0..1325                */
/* ------------------------------------------------------------------ */

export const comboIndex = (a: Card, b: Card): number =>
  a > b ? (a * (a - 1)) / 2 + b : (b * (b - 1)) / 2 + a;

/** The inverse of `comboIndex`: the two cards of each combination, lower card first. */
export const COMBOS: readonly Hole[] = Array.from({ length: CARD_COUNT }, (_, high) =>
  Array.from({ length: high }, (_, low): Hole => [low, high]),
).flat();

/* ------------------------------------------------------------------ */
/* Classes: cells of the 13×13 grid, 0..168, row by row, aces first    */
/* ------------------------------------------------------------------ */

const SIDE = RANKS.length;

/** Suited hands lie above the diagonal, offsuit hands below, pairs on it. */
export function classOf(a: Card, b: Card): number {
  const x = SIDE - 1 - rankOf(a);
  const y = SIDE - 1 - rankOf(b);
  const higher = Math.min(x, y);
  const lower = Math.max(x, y);
  return suitOf(a) === suitOf(b) ? higher * SIDE + lower : lower * SIDE + higher;
}

/** Class of each combination. */
export const COMBO_CLASS: Uint8Array = Uint8Array.from(COMBOS, ([a, b]) => classOf(a, b));

export type ClassKind = 'pair' | 'suited' | 'offsuit';

export interface ClassCell {
  readonly index: number;
  readonly row: number;
  readonly col: number;
  readonly kind: ClassKind;
  /** "AKs", "AKo", "77" */
  readonly name: string;
  /** How many of the 1326 combinations belong to it: 6 per pair, 4 suited, 12 offsuit. */
  readonly combos: 4 | 6 | 12;
}

/** The whole grid in index order, ready to render. */
export const classCells: readonly ClassCell[] = Array.from({ length: CLASS_COUNT }, (_, index): ClassCell => {
  const row = Math.floor(index / SIDE);
  const col = index % SIDE;
  const higher = RANKS.charAt(SIDE - 1 - Math.min(row, col));
  const lower = RANKS.charAt(SIDE - 1 - Math.max(row, col));
  if (row === col) return { index, row, col, kind: 'pair', name: higher + lower, combos: 6 };
  if (row < col) return { index, row, col, kind: 'suited', name: `${higher}${lower}s`, combos: 4 };
  return { index, row, col, kind: 'offsuit', name: `${higher}${lower}o`, combos: 12 };
});

const CLASS_BY_NAME: ReadonlyMap<string, number> = new Map(classCells.map((cell) => [cell.name, cell.index]));

export const className = (index: number): string => classCells[index].name;

export const classCombos = (index: number): 4 | 6 | 12 => classCells[index].combos;

export function classFromName(name: string): number {
  const index = CLASS_BY_NAME.get(name);
  if (index === undefined) throw new Error(`Not a starting hand: "${name}"`);
  return index;
}

/* ------------------------------------------------------------------ */
/* Random numbers and the deck                                         */
/* ------------------------------------------------------------------ */

export interface Rng {
  /** Uniform integer from 0 to n - 1, for n up to 2^31. */
  below(n: number): number;
  /** Uniform number in [0, 1). */
  unit(): number;
}

function rngFrom(next32: () => number): Rng {
  return {
    below(n) {
      if (!(n >= 1)) throw new RangeError(`Cannot choose one of ${n}`);
      // Drawing again when the masked bits are too large keeps every result equally likely.
      const mask = (1 << (32 - Math.clz32(n - 1))) - 1;
      let x = next32() & mask;
      while (x >= n) x = next32() & mask;
      return x;
    },
    unit: () => ((next32() >>> 5) * 2 ** 26 + (next32() >>> 6)) / 2 ** 53,
  };
}

/** Cryptographic randomness. This is what real hands are dealt with. */
export function secureRng(): Rng {
  const pool = new Uint32Array(64);
  let used = pool.length;
  return rngFrom(() => {
    if (used === pool.length) {
      crypto.getRandomValues(pool);
      used = 0;
    }
    return pool[used++];
  });
}

/** The same seed always gives the same numbers (sfc32). For tests and for reproducible estimates, never for dealing. */
export function seededRng(seed: number): Rng {
  let a = 0x9e3779b9;
  let b = 0x243f6a88;
  let c = seed | 0;
  let counter = Math.floor(seed / 2 ** 32) | 1;
  const next = (): number => {
    const sum = (a + b + counter) | 0;
    counter = (counter + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = ((c << 21) | (c >>> 11)) + sum;
    c |= 0;
    return sum >>> 0;
  };
  for (let i = 0; i < 16; i++) next();
  return rngFrom(next);
}

/** 0..51 in order. */
export const newDeck = (): Card[] => Array.from({ length: CARD_COUNT }, (_, card) => card);

/** A shuffled copy (Fisher–Yates). */
export function shuffle(deck: readonly Card[], rng: Rng): Card[] {
  const out = [...deck];
  for (let i = out.length - 1; i > 0; i--) {
    const j = rng.below(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
