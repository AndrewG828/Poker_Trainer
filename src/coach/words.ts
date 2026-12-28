/** Language helpers of the coach: amounts, hands, seats and sizes in plain words. */
import { classCells, classFromName, rankOf, RANKS, suitOf } from '@/poker/cards';
import { describeHole, holding, rankWord, rankWords, type MadeHand } from '@/poker/evaluator';
import { formatAmountWithUnit, type AmountUnits } from '@/poker/format';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { Card, Cents, Hole, Position } from '@/poker/types';
import type { Verdict } from './types';

/** Keeps a number and its unit on one line. */
const NBSP = '\u00a0';

const NUMBERS = 'no one two three four five six seven eight nine ten eleven twelve'.split(' ');
const SUIT_NAMES = ['clubs', 'diamonds', 'hearts', 'spades'];

export const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** "three", and digits from thirteen on. */
export const count = (n: number): string => NUMBERS[n] ?? String(n);

/** "one player", "three players" */
export const counted = (n: number, noun: string): string => `${count(n)} ${noun}${n === 1 ? '' : 's'}`;

/** The same for the start of a sentence, which never begins with a digit: "nine cards", "as many as 14 cards" */
export const countedFirst = (n: number, noun: string): string => `${n in NUMBERS ? '' : 'as many as '}${counted(n, noun)}`;

export type Units = AmountUnits['units'];

const written = (cents: Cents, bb: Cents, units: Units): string => formatAmountWithUnit(cents, { units, bb }).replace(' ', NBSP);

/** Chips that were paid or lie somewhere: "3.7 bb", "$7.40". What is not nothing never reads as "0 bb". */
export function amount(cents: Cents, bb: Cents, units: Units = 'bb'): string {
  const isTiny = units === 'bb' && cents > 0 && cents < 0.05 * bb;
  return isTiny ? `under ${written(bb / 10, bb, units)}` : written(cents, bb, units);
}

/**
 * What a play is worth is an estimate. In money, too, it gets no finer than a
 * tenth of a big blind. The engine gives fractions of a cent and the verdict
 * whole ones: rounded the same way first, both show the same tenth.
 */
export const toTenths = (cents: Cents, bb: Cents): Cents =>
  (Math.sign(cents) * Math.round((Math.round(Math.abs(cents)) * 10) / bb) * bb) / 10;

/** Enough for statistics, and much shorter in storage. */
export const short = (bb: number): number => Math.round(bb * 1000) / 1000;

/** Shortened first, as in storage. Otherwise a hand in the list and its review could be a cent apart. */
export const lossIn = (lossBb: number, bb: Cents): Cents => Math.round(short(lossBb) * bb);

export const costOf = (lossBb: number, bb: Cents): Cents => toTenths(lossIn(lossBb, bb), bb);

/** An average result, for a sentence with "about" in front of it: "3.7 bb", "$7.40". */
export function average(cents: Cents, bb: Cents, units: Units = 'bb'): string {
  const rounded = toTenths(cents, bb);
  return cents > 0 && rounded === 0 ? `under ${written(bb / 10, bb, units)}` : written(rounded, bb, units);
}

export const givenUp = ({ loss, unsure }: Pick<Verdict, 'loss' | 'unsure'>, bb: Cents, units: Units = 'bb'): string =>
  `${unsure ? 'at least' : 'about'} ${average(loss, bb, units)}`;

/** Whole percents. What is not certain never reads as 0% or 100%. */
export const percent = (share: number): string => percentAs(Math.round(share * 100), share);

/** The same for a share that was rounded together with others. */
export function percentAs(rounded: number, share: number): string {
  if (rounded === 0 && share > 1e-6) return 'under 1%';
  if (rounded === 100 && share < 1 - 1e-6) return 'over 99%';
  return `${rounded}%`;
}

export const percentSpan = ([low, high]: readonly [number, number]): string => `${Math.round(low * 100)} to ${percent(high)}`;

/** "AK, KQ and AJ" */
export function listed(items: readonly string[]): string {
  if (items.length < 2) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The text with "a" or "an" in front, numbers read aloud: "an 80%", "a 110%", "a one-third". */
export const withArticle = (text: string): string =>
  /^(8|1[18](\D|$)|(?!one|uni)[aeiou])/i.test(text) ? `an ${text}` : `a ${text}`;

/* ------------------------------------------------------------------ */
/* Seats                                                               */
/* ------------------------------------------------------------------ */

/** "on the button" */
export const at = (position: Position): string => SEAT_NAMES[position].at;
/** "from the button" */
export const from = (position: Position): string => SEAT_NAMES[position].from;

/* ------------------------------------------------------------------ */
/* Hands                                                               */
/* ------------------------------------------------------------------ */

/** "pocket kings", "ace-five suited" */
export function handName(hole: Hole): string {
  const text = describeHole(hole);
  return text.charAt(0).toLowerCase() + text.slice(1);
}

export const isPair = (hole: Hole): boolean => rankOf(hole[0]) === rankOf(hole[1]);

const MADE: Readonly<Record<Exclude<MadeHand, 'high-card'>, string>> = {
  'straight-flush': 'a straight flush',
  quads: 'four of a kind',
  'full-house': 'a full house',
  flush: 'a flush',
  straight: 'a straight',
  set: 'a set',
  trips: 'trips',
  'two-pair': 'two pair',
  overpair: 'an overpair',
  'top-pair': 'top pair',
  'middle-pair': 'middle pair',
  'low-pair': 'a low pair',
  'bottom-pair': 'bottom pair',
  underpair: 'a small pocket pair',
  board: 'only the board',
};

/** The names a beginner cannot know yet, in words that explain themselves. */
const SIMPLER: Partial<Record<string, string>> = {
  'a set': 'three of a kind',
  trips: 'three of a kind',
  'an overpair': 'a pair above the board',
  'a gutshot': 'a straight draw',
};

export const inSimpleWords = (name: string): string => SIMPLER[name] ?? name;

const ONE_PAIR: ReadonlySet<MadeHand> = new Set([
  'overpair',
  'top-pair',
  'middle-pair',
  'low-pair',
  'bottom-pair',
  'underpair',
]);

export const isOnePair = (made: MadeHand): boolean => ONE_PAIR.has(made);

/** What the hero holds, relative to the board: "top pair", "a flush draw", "ace high". */
export function madeName(hole: Hole, board: readonly Card[]): string {
  if (board.length < 3) return handName(hole);
  const { made, flushDraw, straightDraw } = holding(hole, board);
  if (made !== 'high-card') return MADE[made];
  if (flushDraw) return 'a flush draw';
  if (straightDraw) return straightDraw === 'gutshot' ? 'a gutshot' : 'a straight draw';
  return isPair(hole) ? handName(hole) : `${rankWord(Math.max(...hole.map(rankOf)))} high`;
}

/** Unseen cards of the hero's flush-draw suit that beat the hero's best card in it. Null without a flush draw. */
export function higherFlushCards(hole: Hole, board: readonly Card[]): { readonly cards: number; readonly suit: string } | null {
  if (board.length < 3 || !holding(hole, board).flushDraw) return null;
  const all = [...hole, ...board];
  const suit = [0, 1, 2, 3].find((s) => all.filter((card) => suitOf(card) === s).length === 4);
  if (suit === undefined) return null;
  const mine = Math.max(...hole.filter((card) => suitOf(card) === suit).map(rankOf));
  const onBoard = board.filter((card) => suitOf(card) === suit).map(rankOf);
  const cards = RANKS.split('').filter((_, rank) => rank > mine && !onBoard.includes(rank)).length;
  return { cards, suit: SUIT_NAMES[suit] };
}

/**
 * Unpaired hands of a range that share a card with the hero's and have a better
 * second one, the most common first: AK, KQ and AJ against KJ.
 */
export function dominators(hole: Hole, grid: readonly number[]): string[] {
  const [low, high] = hole.map(rankOf).sort((x, y) => x - y);
  if (high === low) return [];
  const weights = new Map<string, number>();
  for (const { index, kind, combos, name } of classCells) {
    const [a, b] = [name.charAt(0), name.charAt(1)].map((rank) => RANKS.indexOf(rank));
    const betterKicker = (a === high && b > low) || (b === high && a > low) || (b === low && a > high);
    const weight = grid[index] * combos;
    if (kind === 'pair' || !betterKicker || weight <= 0) continue;
    // Suited and offsuit are one name in a sentence.
    const short = name.slice(0, 2);
    weights.set(short, (weights.get(short) ?? 0) + weight);
  }
  // At least half of the possible combinations, so the claim holds for the range as a whole.
  return [...weights]
    .filter(([, weight]) => weight >= 8)
    .sort((x, y) => y[1] - x[1])
    .map(([name]) => name);
}

/** The strongest part of a narrow range before the flop: "queens or better and AK". Null if it is not that narrow. */
export function narrowRange(grid: readonly number[]): string | null {
  const share = (name: string): number => grid[classFromName(name)];
  const downwards = [...RANKS].reverse();
  const pairs = downwards.findIndex((r) => share(r + r) < 0.5);
  const aces = downwards.slice(1).map((r) => `A${r}`);
  const strongAces = aces.filter((name) => (share(`${name}s`) * 4 + share(`${name}o`) * 12) / 16 >= 0.5);
  const total = classCells.reduce((sum, { index, combos }) => sum + grid[index] * combos, 0);
  const named = pairs * 6 + strongAces.length * 16;
  // The words have to describe the range they stand for.
  if (pairs < 1 || total > 120 || named < 0.75 * total || named > 1.35 * total) return null;
  const lowest = rankWords(RANKS.indexOf(downwards[pairs - 1]));
  return listed([pairs === 1 ? lowest : `${lowest} or better`, ...strongAces]);
}

/* ------------------------------------------------------------------ */
/* Sizes                                                               */
/* ------------------------------------------------------------------ */

const SIZES: readonly { readonly at: number; readonly near: number; readonly adjective: string; readonly noun: string }[] = [
  { at: 1 / 4, near: 0.03, adjective: 'quarter-pot', noun: 'a quarter of the pot' },
  { at: 1 / 3, near: 0.035, adjective: 'one-third-pot', noun: 'a third of the pot' },
  { at: 1 / 2, near: 0.04, adjective: 'half-pot', noun: 'half the pot' },
  { at: 2 / 3, near: 0.04, adjective: 'two-thirds-pot', noun: 'two thirds of the pot' },
  { at: 3 / 4, near: 0.04, adjective: 'three-quarter-pot', noun: 'three quarters of the pot' },
  { at: 1, near: 0.06, adjective: 'pot-sized', noun: 'the whole pot' },
  { at: 1.5, near: 0.08, adjective: 'one-and-a-half-pot', noun: 'one and a half times the pot' },
  { at: 2, near: 0.1, adjective: 'double-pot', noun: 'twice the pot' },
];

const nearestSize = (fraction: number) => SIZES.find((size) => Math.abs(size.at - fraction) <= size.near);

/** Below this a bet has no size worth a number. */
const TINY = 0.1;
/** From here on a size is told in pots: "3.5 times the pot". */
const HUGE = 2.1;

/** To the nearest twentieth: at the table nobody thinks of a bet as 126% of the pot. */
const roundSize = (fraction: number): string => `${Math.round(fraction * 20) * 5}%`;

/** "3.5 times the pot", "4 times the pot" */
export const potsOf = (pots: number): string => `${Math.round(pots * 10) / 10} times the pot`;

/** "half the pot", "40% of the pot", "3.5 times the pot" */
export function sizeNoun(fraction: number): string {
  const name = nearestSize(fraction)?.noun;
  if (name) return name;
  if (fraction < TINY) return 'a tiny part of the pot';
  return fraction > HUGE ? potsOf(fraction) : `${roundSize(fraction)} of the pot`;
}

/** "a half-pot bet", "a 125%-pot bet", "a bet of 3.5 times the pot" */
export function betOfSize(fraction: number): string {
  const name = nearestSize(fraction)?.adjective;
  if (!name && fraction > HUGE) return `a bet of ${sizeNoun(fraction)}`;
  return `${withArticle(name ?? (fraction < TINY ? 'tiny' : `${roundSize(fraction)}-pot`))} bet`;
}
