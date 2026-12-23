/**
 * Hand evaluation and the words for it. A hand is four 13-bit rank masks, one
 * per suit. Its score is `category << 20 | five 4-bit ranks`, the same number
 * engine/src/eval.rs produces: higher wins, equal ties.
 */
import { rankOf, suitOf } from './cards';
import type { Card, HandCategory, HandValue, Hole } from './types';

const CATEGORIES: readonly HandCategory[] = [
  'high-card',
  'pair',
  'two-pair',
  'trips',
  'straight',
  'flush',
  'full-house',
  'quads',
  'straight-flush',
];

const PAIR = 1 << 20;
const TWO_PAIR = 2 << 20;
const TRIPS = 3 << 20;
const STRAIGHT = 4 << 20;
const FLUSH = 5 << 20;
const FULL_HOUSE = 6 << 20;
const QUADS = 7 << 20;
const STRAIGHT_FLUSH = 8 << 20;

const ACE = 12;
const FIVE = 3;
const RANK_SETS = 1 << 13;
const WHEEL = 0b1_0000_0000_1111;

/** The five highest ranks of a set of ranks, one hex digit each. */
const TOP_FIVE = new Uint32Array(RANK_SETS);
/** Score of the best straight in a set of ranks, 0 without one. */
const STRAIGHT_SCORE = new Uint32Array(RANK_SETS);
/** Score of the cards of one suit: a flush or straight flush, 0 with fewer than five of them. */
const SUITED_SCORE = new Uint32Array(RANK_SETS);

for (let ranks = 0; ranks < RANK_SETS; ranks++) {
  let digits = 0;
  let count = 0;
  for (let rank = ACE; rank >= 0; rank--) {
    if ((ranks & (1 << rank)) === 0) continue;
    if (count < 5) digits |= rank << (16 - 4 * count);
    count++;
  }
  let top = (ranks & WHEEL) === WHEEL ? FIVE : -1;
  for (let rank = 4; rank <= ACE; rank++) {
    const run = 0b11111 << (rank - 4);
    if ((ranks & run) === run) top = rank;
  }
  TOP_FIVE[ranks] = digits;
  if (top >= 0) STRAIGHT_SCORE[ranks] = STRAIGHT | (top << 16);
  if (count >= 5) SUITED_SCORE[ranks] = top >= 0 ? STRAIGHT_FLUSH | (top << 16) : FLUSH | digits;
}

const highest = (ranks: number): number => 31 - Math.clz32(ranks);

/**
 * Score of five to seven cards given as one rank mask per suit. The hot path of
 * every simulation: no loops, no allocation.
 */
export function scoreMasks(c: number, d: number, h: number, s: number): number {
  // Among seven cards only one suit can hold five, and a flush then rules out
  // quads and full houses, so it can be settled first.
  const suited = SUITED_SCORE[c] | SUITED_SCORE[d] | SUITED_SCORE[h] | SUITED_SCORE[s];
  if (suited !== 0) return suited;

  const any = c | d | h | s;
  const two = ((c | d) & (h | s)) | (c & d) | (h & s);
  if (two === 0) return STRAIGHT_SCORE[any] || TOP_FIVE[any];

  const three = (c & d & (h | s)) | (h & s & (c | d));
  if (three !== 0) {
    const four = c & d & h & s;
    if (four !== 0) {
      const quad = highest(four);
      return QUADS | (quad << 16) | (highest(any & ~(1 << quad)) << 12);
    }
    const trip = highest(three);
    const rest = two & ~(1 << trip);
    if (rest !== 0) return FULL_HOUSE | (trip << 16) | (highest(rest) << 12);
    if (STRAIGHT_SCORE[any] !== 0) return STRAIGHT_SCORE[any];
    return TRIPS | (trip << 16) | ((TOP_FIVE[any & ~(1 << trip)] >> 12) << 8);
  }
  if (STRAIGHT_SCORE[any] !== 0) return STRAIGHT_SCORE[any];

  const pair = highest(two);
  const rest = two & ~(1 << pair);
  if (rest !== 0) {
    const second = highest(rest);
    const kicker = highest(any & ~(1 << pair) & ~(1 << second));
    return TWO_PAIR | (pair << 16) | (second << 12) | (kicker << 8);
  }
  return PAIR | (pair << 16) | ((TOP_FIVE[any & ~(1 << pair)] >> 8) << 4);
}

/** Score of five, six or seven cards. */
export function score(cards: readonly Card[]): number {
  let c = 0;
  let d = 0;
  let h = 0;
  let s = 0;
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    const rank = 1 << (card >> 2);
    const suit = card & 3;
    if (suit === 0) c |= rank;
    else if (suit === 1) d |= rank;
    else if (suit === 2) h |= rank;
    else s |= rank;
  }
  return scoreMasks(c, d, h, s);
}

/* ------------------------------------------------------------------ */
/* Words                                                               */
/* ------------------------------------------------------------------ */

const RANK_WORDS = [
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'jack',
  'queen',
  'king',
  'ace',
] as const;

/** "nine" */
export const rankWord = (rank: number): string => RANK_WORDS[rank];
/** "nines", "sixes" */
export const rankWords = (rank: number): string => RANK_WORDS[rank] + (RANK_WORDS[rank] === 'six' ? 'es' : 's');

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const CATEGORY_WORDS: Readonly<Record<HandCategory, string>> = {
  'high-card': 'High card',
  pair: 'Pair',
  'two-pair': 'Two pair',
  trips: 'Three of a kind',
  straight: 'Straight',
  flush: 'Flush',
  'full-house': 'Full house',
  quads: 'Four of a kind',
  'straight-flush': 'Straight flush',
};

const digit = (value: number, index: number): number => (value >> (16 - 4 * index)) & 15;
const categoryOf = (value: number): HandCategory => CATEGORIES[value >> 20];

/** Ranks of the five cards that play, strongest group first. */
function playingRanks(value: number): number[] {
  const [a, b, c, d, e] = [0, 1, 2, 3, 4].map((i) => digit(value, i));
  switch (categoryOf(value)) {
    case 'straight':
    case 'straight-flush':
      // Below the deuce comes the ace: 5 4 3 2 A.
      return [a, a - 1, a - 2, a - 3, a === FIVE ? ACE : a - 4];
    case 'quads':
      return [a, a, a, a, b];
    case 'full-house':
      return [a, a, a, b, b];
    case 'trips':
      return [a, a, a, b, c];
    case 'two-pair':
      return [a, a, b, b, c];
    case 'pair':
      return [a, a, b, c, d];
    default:
      return [a, b, c, d, e];
  }
}

/** Among cards of equal use the ones listed first are chosen, so put the hole cards first. */
function bestFive(cards: readonly Card[], value: number): Card[] {
  const category = categoryOf(value);
  const oneSuit = category === 'flush' || category === 'straight-flush';
  const suit = oneSuit ? [0, 1, 2, 3].find((s) => cards.filter((card) => suitOf(card) === s).length >= 5) : undefined;
  const left = cards.filter((card) => suit === undefined || suitOf(card) === suit);
  return playingRanks(value).map((rank) => left.splice(left.findIndex((card) => rankOf(card) === rank), 1)[0]);
}

function longText(value: number): string {
  const category = categoryOf(value);
  const words = CATEGORY_WORDS[category];
  const a = digit(value, 0);
  const b = digit(value, 1);
  switch (category) {
    case 'high-card':
      return `${capital(rankWord(a))} high`;
    case 'pair':
      return `Pair of ${rankWords(a)}`;
    case 'two-pair':
      return `${words}, ${rankWords(a)} and ${rankWords(b)}`;
    case 'full-house':
      return `${words}, ${rankWords(a)} full of ${rankWords(b)}`;
    case 'trips':
    case 'quads':
      return `${words}, ${rankWords(a)}`;
    case 'flush':
      return `${words}, ${rankWord(a)} high`;
    default:
      if (category === 'straight-flush' && a === ACE) return 'Royal flush';
      return `${words}, ${rankWord(playingRanks(value)[4])} to ${rankWord(a)}`;
  }
}

/** The best five of five to seven cards. */
export function evaluate(cards: readonly Card[]): HandValue {
  const value = score(cards);
  const category = categoryOf(value);
  const royal = category === 'straight-flush' && digit(value, 0) === ACE;
  return {
    score: value,
    category,
    best: bestFive(cards, value),
    short: royal ? 'Royal flush' : CATEGORY_WORDS[category],
    long: longText(value),
  };
}

/** "Pocket kings", "Ace-king suited", "Nine-four offsuit" */
export function describeHole(hole: Hole): string {
  const [a, b] = hole;
  if (rankOf(a) === rankOf(b)) return `Pocket ${rankWords(rankOf(a))}`;
  const high = rankWord(Math.max(rankOf(a), rankOf(b)));
  const low = rankWord(Math.min(rankOf(a), rankOf(b)));
  return `${capital(high)}-${low} ${suitOf(a) === suitOf(b) ? 'suited' : 'offsuit'}`;
}

/* ------------------------------------------------------------------ */
/* What the hole cards add to the board                                */
/* ------------------------------------------------------------------ */

/** Strongest first. Pairs, trips and quads that lie on the board belong to everybody and do not count. */
export type MadeHand =
  | 'straight-flush'
  | 'quads'
  | 'full-house'
  | 'flush'
  | 'straight'
  /** Pocket pair and a third card on the board. */
  | 'set'
  /** One hole card and a pair on the board. */
  | 'trips'
  /** Both hole cards pair the board. */
  | 'two-pair'
  /** Pocket pair above every board card. */
  | 'overpair'
  | 'top-pair'
  | 'middle-pair'
  | 'low-pair'
  | 'bottom-pair'
  /** Pocket pair below every board card. */
  | 'underpair'
  | 'high-card'
  /** The hole cards do not play. */
  | 'board';

export interface Holding {
  readonly made: MadeHand;
  /** Highest hole card. Names a hand without a pair. */
  readonly high: number;
  readonly flushDraw: boolean;
  /** Open-ended and double gutshot: two ranks help. Gutshot: one. */
  readonly straightDraw: 'open-ended' | 'double-gutshot' | 'gutshot' | null;
}

const rankSet = (cards: readonly Card[]): number => cards.reduce((set, card) => set | (1 << rankOf(card)), 0);

function pairOnBoard(rank: number, pocket: boolean, board: readonly Card[]): MadeHand {
  const ranks = [...new Set(board.map(rankOf))];
  const above = ranks.filter((r) => r > rank).length;
  if (above === 0) return pocket ? 'overpair' : 'top-pair';
  if (above === ranks.length) return 'underpair';
  if (!pocket && above === ranks.length - 1) return 'bottom-pair';
  return above === 1 ? 'middle-pair' : 'low-pair';
}

function madeHand(hole: Hole, board: readonly Card[], value: number): MadeHand {
  if (board.length === 5 && score(board) === value) return 'board';
  const inHole = (rank: number): number => hole.filter((card) => rankOf(card) === rank).length;
  const pocket = rankOf(hole[0]) === rankOf(hole[1]);
  const category = categoryOf(value);
  const first = digit(value, 0);
  switch (category) {
    case 'quads':
      return inHole(first) > 0 ? 'quads' : 'high-card';
    case 'trips':
      return (['high-card', 'trips', 'set'] as const)[inHole(first)];
    case 'two-pair': {
      const mine = [first, digit(value, 1)].filter((rank) => inHole(rank) > 0);
      if (mine.length === 2) return 'two-pair';
      return mine.length === 1 ? pairOnBoard(mine[0], pocket, board) : 'high-card';
    }
    case 'pair':
      return inHole(first) > 0 ? pairOnBoard(first, pocket, board) : 'high-card';
    default:
      return category;
  }
}

function straightDraw(hole: Hole, board: readonly Card[]): Holding['straightDraw'] {
  const all = rankSet([...hole, ...board]);
  const shared = rankSet(board);
  // A rank counts only if the hero's straight beats the one everybody would have.
  const completes = (rank: number): boolean =>
    (all & (1 << rank)) === 0 && STRAIGHT_SCORE[all | (1 << rank)] > STRAIGHT_SCORE[shared | (1 << rank)];
  const helping = RANK_WORDS.filter((_, rank) => completes(rank)).length;
  if (helping === 0) return null;
  if (helping === 1) return 'gutshot';
  for (let low = 0; low + 4 <= ACE; low++) {
    const run = 0b1111 << low;
    if ((all & run) === run && completes(low === 0 ? ACE : low - 1) && completes(low + 4)) return 'open-ended';
  }
  return 'double-gutshot';
}

/** The hero's hand relative to a board of three to five cards. */
export function holding(hole: Hole, board: readonly Card[]): Holding {
  const value = score([...hole, ...board]);
  const more = board.length < 5;
  const fourToFlush = [0, 1, 2, 3].some(
    (suit) =>
      hole.some((card) => suitOf(card) === suit) &&
      [...hole, ...board].filter((card) => suitOf(card) === suit).length === 4,
  );
  return {
    made: madeHand(hole, board, value),
    high: Math.max(rankOf(hole[0]), rankOf(hole[1])),
    flushDraw: more && value < FLUSH && fourToFlush,
    straightDraw: more && value < STRAIGHT ? straightDraw(hole, board) : null,
  };
}

const MADE_WORDS: Readonly<Record<Exclude<MadeHand, 'high-card'>, string>> = {
  'straight-flush': 'Straight flush',
  quads: 'Four of a kind',
  'full-house': 'Full house',
  flush: 'Flush',
  straight: 'Straight',
  set: 'Set',
  trips: 'Trips',
  'two-pair': 'Two pair',
  overpair: 'Overpair',
  'top-pair': 'Top pair',
  'middle-pair': 'Middle pair',
  'low-pair': 'Low pair',
  'bottom-pair': 'Bottom pair',
  underpair: 'Underpair',
  board: 'Playing the board',
};

const STRAIGHT_DRAW_WORDS = {
  'open-ended': 'Open-ended straight draw',
  'double-gutshot': 'Double gutshot',
  gutshot: 'Gutshot',
} as const;

/**
 * Short label for the hero's cards: "Top pair", "Set", "Flush draw", "Top pair
 * + flush draw", "Ace high". At most two parts, so it fits under the cards.
 */
export function describeMade(hole: Hole, board: readonly Card[]): string {
  if (board.length < 3) return describeHole(hole);
  const { made, high, flushDraw, straightDraw: straight } = holding(hole, board);
  const second = straight === 'gutshot' ? 'gutshot' : 'straight draw';
  if (made === 'high-card') {
    if (flushDraw) return straight ? `Flush draw + ${second}` : 'Flush draw';
    if (straight) return STRAIGHT_DRAW_WORDS[straight];
    // Two pair or quads on the board beat a small pocket pair, but "five high" would be the wrong name for it.
    return rankOf(hole[0]) === rankOf(hole[1]) ? describeHole(hole) : `${capital(rankWord(high))} high`;
  }
  // Only the full evaluation tells a royal flush from other straight flushes.
  const words = made === 'straight-flush' ? evaluate([...hole, ...board]).short : MADE_WORDS[made];
  if (flushDraw) return `${words} + flush draw`;
  return straight ? `${words} + ${second}` : words;
}
