/**
 * Ranges: a weight from 0 to 1 for each of the 1326 combinations, their picture
 * on the 13x13 grid, and what every hand wins against whole ranges.
 */
import {
  CARD_COUNT,
  CLASS_COUNT,
  COMBO_CLASS,
  COMBO_COUNT,
  COMBOS,
  newDeck,
  seededRng,
  shuffle,
} from './cards';
import { scoreMasks } from './evaluator';
import type { Card } from './types';

/** One number per combination, in the order of `COMBOS`. */
export type Range = Float32Array;

const FIRST = Uint8Array.from(COMBOS, ([a]) => a);
const SECOND = Uint8Array.from(COMBOS, ([, b]) => b);

/** Every hand that needs none of these cards, with full weight. */
export const allHands = (dead: readonly Card[] = []): Range =>
  Float32Array.from({ length: COMBO_COUNT }, (_, combo) =>
    dead.includes(FIRST[combo]) || dead.includes(SECOND[combo]) ? 0 : 1,
  );

/** The same value for every combination of a starting hand. */
export const fromGrid = (grid: ArrayLike<number>): Range => Float32Array.from(COMBO_CLASS, (cls) => grid[cls]);

/** Average value of each starting hand, by weight. 0 for hands without any weight. */
export function toGrid(values: ArrayLike<number>, weights: ArrayLike<number>): number[] {
  const sums = new Float64Array(CLASS_COUNT);
  const masses = new Float64Array(CLASS_COUNT);
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    sums[COMBO_CLASS[combo]] += values[combo] * weights[combo];
    masses[COMBO_CLASS[combo]] += weights[combo];
  }
  return Array.from(sums, (sum, cls) => (masses[cls] > 0 ? sum / masses[cls] : 0));
}

export const massOf = (range: ArrayLike<number>): number => {
  let mass = 0;
  for (let combo = 0; combo < COMBO_COUNT; combo++) mass += range[combo];
  return mass;
};

/** Average of `values` over a range. */
export function averageOver(range: ArrayLike<number>, values: ArrayLike<number>): number {
  let sum = 0;
  for (let combo = 0; combo < COMBO_COUNT; combo++) sum += range[combo] * values[combo];
  return sum / (massOf(range) || 1);
}

/** How much of a range is possible once these cards are gone. */
export function massWithout(range: ArrayLike<number>, dead: readonly Card[]): number {
  let mass = 0;
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    if (!dead.includes(FIRST[combo]) && !dead.includes(SECOND[combo])) mass += range[combo];
  }
  return mass;
}

/** For each combination: how much of `range` shares no card with it. */
export function massAgainst(range: Range): Float64Array {
  const byCard = new Float64Array(CARD_COUNT);
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    byCard[FIRST[combo]] += range[combo];
    byCard[SECOND[combo]] += range[combo];
  }
  const mass = massOf(range);
  return Float64Array.from(range, (own, combo) => Math.max(0, mass - byCard[FIRST[combo]] - byCard[SECOND[combo]] + own));
}

export interface Opponent {
  readonly range: Range;
  /** Chance that they give up, for each of our combinations. Without it they always stay. */
  readonly folds?: ArrayLike<number>;
}

/** One complete board with all possible hands in order of strength. */
interface Ranked {
  /** Weakest first. */
  readonly order: Uint16Array;
  /** Where each group of equally strong hands ends in `order`. */
  readonly ends: Uint16Array;
}

const PREFLOP_BOARDS = 600;
const ALL_BOARDS = 2_598_960;
const FLOP_STEPS = [1, 2, 3];
/** Ways to pick 0 to 4 suits. */
const SUIT_CHOICES = [1, 4, 6, 4, 1];

/**
 * A fair sample of whole boards. All mixes of ranks stand in line, highest cards
 * first, each as long as it is likely, and boards are taken from that line at
 * equal distances. Only the suits are drawn at random. Equities from 600 such
 * boards are off by about one point.
 */
function evenBoards(count: number): Card[][] {
  const rng = seededRng(1);
  const boards: Card[][] = [];
  let passed = 0;
  const visit = (ranks: readonly number[], likely: number): void => {
    if (ranks.length < 5) {
      for (let rank = ranks.at(-1) ?? 12; rank >= 0; rank--) {
        const copies = ranks.filter((r) => r === rank).length;
        if (copies < 4) visit([...ranks, rank], (likely / SUIT_CHOICES[copies]) * SUIT_CHOICES[copies + 1]);
      }
      return;
    }
    passed += likely;
    while (passed > ((boards.length + 0.5) * ALL_BOARDS) / count) {
      const suits = ranks.map(() => shuffle([0, 1, 2, 3], rng));
      boards.push(ranks.map((rank, i) => rank * 4 + suits[ranks.indexOf(rank)][i - ranks.indexOf(rank)]));
    }
  };
  visit([], 1);
  return boards;
}

/**
 * Cards that complete a board: everything on the turn, 147 pairs on the flop in
 * which each card comes up equally often, and 600 boards before the flop.
 */
function completions(board: readonly Card[]): Card[][] {
  if (board.length === 0) return evenBoards(PREFLOP_BOARDS);
  if (board.length === 5) return [[]];
  const deck = shuffle(
    newDeck().filter((card) => !board.includes(card)),
    seededRng(1),
  );
  if (board.length === 4) return deck.map((card) => [card]);
  return FLOP_STEPS.flatMap((step) => deck.map((card, i) => [card, deck[(i + step) % deck.length]]));
}

function rankHands(board: readonly Card[]): Ranked {
  const suits = [0, 0, 0, 0];
  for (const card of board) suits[card & 3] |= 1 << (card >> 2);
  const keys = new Float64Array(COMBO_COUNT);
  let count = 0;
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    const a = FIRST[combo];
    const b = SECOND[combo];
    if (board.includes(a) || board.includes(b)) continue;
    suits[a & 3] ^= 1 << (a >> 2);
    suits[b & 3] ^= 1 << (b >> 2);
    keys[count++] = scoreMasks(suits[0], suits[1], suits[2], suits[3]) * COMBO_COUNT + combo;
    suits[a & 3] ^= 1 << (a >> 2);
    suits[b & 3] ^= 1 << (b >> 2);
  }
  const sorted = keys.subarray(0, count).sort();
  const strength = (i: number): number => Math.floor(sorted[i] / COMBO_COUNT);
  const ends: number[] = [];
  for (let i = 1; i <= count; i++) if (i === count || strength(i) !== strength(i - 1)) ends.push(i);
  return { order: Uint16Array.from(sorted, (key) => key % COMBO_COUNT), ends: Uint16Array.from(ends) };
}

/** Everything that can still come on one board, ready to compare ranges on. */
export class Runouts {
  private readonly boards: readonly Ranked[];
  private readonly byCard = new Float64Array(CARD_COUNT);
  private readonly weakerByCard = new Float64Array(CARD_COUNT);
  private readonly before = new Float64Array(COMBO_COUNT);
  private readonly beaten = new Float64Array(COMBO_COUNT);
  private readonly possible = new Float64Array(COMBO_COUNT);

  constructor(board: readonly Card[]) {
    this.boards = completions(board).map((rest) => rankHands([...board, ...rest]));
  }

  /**
   * Share of the pot each combination wins against all of these opponents, who
   * hold their hands independently of each other. An opponent who folds counts
   * as beaten. Exact on turn and river against one opponent. 0 for combinations
   * that are not possible here.
   */
  shares(opponents: readonly Opponent[]): Float32Array {
    const won = new Float64Array(COMBO_COUNT);
    const seen = new Float64Array(COMBO_COUNT);
    const share = new Float64Array(COMBO_COUNT);
    const chance = new Float64Array(COMBO_COUNT);
    for (const board of this.boards) {
      const { order } = board;
      share.fill(1);
      chance.fill(1);
      opponents.forEach(({ range, folds }, n) => {
        // Players who have not acted yet all have the same range.
        if (range !== opponents[n - 1]?.range) this.meet(board, range);
        for (let i = 0; i < order.length; i++) {
          const combo = order[i];
          const fold = folds === undefined ? 0 : folds[combo];
          share[combo] *= fold + (1 - fold) * this.beaten[combo];
          chance[combo] *= this.possible[combo];
        }
      });
      for (let i = 0; i < order.length; i++) {
        const combo = order[i];
        won[combo] += chance[combo] * share[combo];
        seen[combo] += chance[combo];
      }
    }
    return Float32Array.from(won, (sum, combo) => (seen[combo] > 0 ? sum / seen[combo] : 0));
  }

  /** The same for a single combination, much faster. */
  shareOf(combo: number, opponents: readonly Opponent[]): number {
    const [a, b] = COMBOS[combo];
    let won = 0;
    let seen = 0;
    for (const { order, ends } of this.boards) {
      const at = order.indexOf(combo);
      if (at < 0) continue;
      const group = ends.findIndex((end) => end > at);
      const from = group === 0 ? 0 : ends[group - 1];
      const to = ends[group];
      let share = 1;
      let chance = 1;
      for (const { range, folds } of opponents) {
        let weaker = 0;
        let ties = 0;
        let stronger = 0;
        for (let i = 0; i < order.length; i++) {
          const other = order[i];
          const weight = range[other];
          if (weight === 0) continue;
          const [c, d] = [FIRST[other], SECOND[other]];
          if (c === a || c === b || d === a || d === b) continue;
          if (i < from) weaker += weight;
          else if (i < to) ties += weight;
          else stronger += weight;
        }
        const possible = weaker + ties + stronger;
        const fold = folds?.[combo] ?? 0;
        share *= fold + (1 - fold) * (possible > 0 ? (weaker + ties / 2) / possible : 0.5);
        chance *= possible;
      }
      won += chance * share;
      seen += chance;
    }
    return seen > 0 ? won / seen : 0;
  }

  /** Works out which share of a range each combination beats on one complete board, and how much of it is possible. */
  private meet({ order, ends }: Ranked, range: Range): void {
    const { byCard, weakerByCard, before, beaten, possible } = this;
    byCard.fill(0);
    weakerByCard.fill(0);
    let mass = 0;
    for (let i = 0; i < order.length; i++) {
      const combo = order[i];
      const weight = range[combo];
      if (weight === 0) continue;
      mass += weight;
      byCard[FIRST[combo]] += weight;
      byCard[SECOND[combo]] += weight;
    }
    let weaker = 0;
    let start = 0;
    for (let group = 0; group < ends.length; group++) {
      const end = ends[group];
      for (let i = start; i < end; i++) {
        const combo = order[i];
        before[i] = weaker - weakerByCard[FIRST[combo]] - weakerByCard[SECOND[combo]];
      }
      for (let i = start; i < end; i++) {
        const combo = order[i];
        const weight = range[combo];
        if (weight === 0) continue;
        weaker += weight;
        weakerByCard[FIRST[combo]] += weight;
        weakerByCard[SECOND[combo]] += weight;
      }
      for (let i = start; i < end; i++) {
        const combo = order[i];
        const a = FIRST[combo];
        const b = SECOND[combo];
        const own = range[combo];
        const upToTies = weaker - weakerByCard[a] - weakerByCard[b] + own;
        const others = Math.max(0, mass - byCard[a] - byCard[b] + own);
        // All of what is weaker and half of what ties.
        beaten[combo] = others > 1e-9 ? (before[i] + upToTies) / 2 / others : 0.5;
        possible[combo] = others;
      }
      start = end;
    }
  }
}
