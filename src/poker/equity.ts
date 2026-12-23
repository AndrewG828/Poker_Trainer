/**
 * Win chances. Exact as soon as enough of the board is known. Before that a
 * sample is taken, always with the same random numbers, so the same question
 * always gets the same answer.
 */
import type { Equity } from '@/brain/types';
import { COMBOS, newDeck, seededRng } from './cards';
import { scoreMasks } from './evaluator';
import type { Card, Hole } from './types';

const BOARD_SIZE = 5;
const SAMPLE_SEED = 1;

/** Four rank masks, one per suit. */
type Masks = Int32Array;

/** Writes the masks of `base` plus the first `count` cards into `out`. */
function fill(out: Masks, base: Masks, cards: readonly Card[], count: number): Masks {
  for (let suit = 0; suit < 4; suit++) out[suit] = base[suit];
  for (let i = 0; i < count; i++) out[cards[i] & 3] |= 1 << (cards[i] >> 2);
  return out;
}

const NO_CARDS: Masks = new Int32Array(4);
const masksOf = (cards: readonly Card[]): Masks => fill(new Int32Array(4), NO_CARDS, cards, cards.length);

const scoreWith = (a: Masks, b: Masks): number => scoreMasks(a[0] | b[0], a[1] | b[1], a[2] | b[2], a[3] | b[3]);

const deckWithout = (dead: readonly Card[]): Card[] => newDeck().filter((card) => !dead.includes(card));

/**
 * Calls `visit` with complete boards: all of them if at most two cards are
 * missing, otherwise `samples` random ones. The masks are reused between calls.
 */
function forEachBoard(board: readonly Card[], deck: readonly Card[], samples: number, visit: (full: Masks) => void): void {
  const known = masksOf(board);
  const full = new Int32Array(4);
  const missing = BOARD_SIZE - board.length;
  if (missing === 0) return visit(known);
  if (missing === 1) return deck.forEach((card) => visit(fill(full, known, [card], 1)));
  if (missing === 2) {
    for (let i = 1; i < deck.length; i++) for (let j = 0; j < i; j++) visit(fill(full, known, [deck[i], deck[j]], 2));
    return;
  }
  const rng = seededRng(SAMPLE_SEED);
  const cards = [...deck];
  for (let n = 0; n < samples; n++) {
    for (let i = 0; i < missing; i++) {
      const j = i + rng.below(cards.length - i);
      const card = cards[j];
      cards[j] = cards[i];
      cards[i] = card;
    }
    visit(fill(full, known, cards, missing));
  }
}

/**
 * Chances of known hands against each other. Exact with three or more board
 * cards, otherwise from `samples` random boards (one standard error is about
 * 0.2 points with the default).
 */
export function equities(holes: readonly Hole[], board: readonly Card[], samples = 50_000): Equity[] {
  const hands = holes.map(masksOf);
  const shares = new Float64Array(hands.length);
  const wins = new Float64Array(hands.length);
  const ties = new Float64Array(hands.length);
  const scores = new Int32Array(hands.length);
  let boards = 0;
  forEachBoard(board, deckWithout([...holes.flat(), ...board]), samples, (full) => {
    boards++;
    let best = 0;
    let winners = 0;
    for (let i = 0; i < hands.length; i++) {
      const value = scoreWith(hands[i], full);
      scores[i] = value;
      if (value > best) {
        best = value;
        winners = 1;
      } else if (value === best) winners++;
    }
    for (let i = 0; i < hands.length; i++) {
      if (scores[i] !== best) continue;
      shares[i] += 1 / winners;
      if (winners === 1) wins[i]++;
      else ties[i]++;
    }
  });
  return hands.map((_, i) => ({ equity: shares[i] / boards, win: wins[i] / boards, tie: ties[i] / boards }));
}

/**
 * Share of the pot one hand wins against a range, given as a weight for each of
 * the 1326 combinations. Exact on turn and river, otherwise from `samples`
 * pairs of opposing hand and board. 0.5 if no hand of the range is possible.
 */
export function rangeEquity(
  hole: Hole,
  weights1326: ArrayLike<number>,
  board: readonly Card[],
  samples = 20_000,
): number {
  const known = [...hole, ...board];
  const possible = COMBOS.flatMap(([a, b], combo) =>
    weights1326[combo] > 0 && !known.includes(a) && !known.includes(b)
      ? [{ a, b, masks: masksOf([a, b]), weight: weights1326[combo] }]
      : [],
  );
  const mass = possible.reduce((sum, hand) => sum + hand.weight, 0);
  if (mass === 0) return 0.5;

  const deck = deckWithout(known);
  const mine = masksOf(hole);
  const result = (theirs: Masks, full: Masks): number => {
    const difference = scoreWith(mine, full) - scoreWith(theirs, full);
    return difference > 0 ? 1 : difference === 0 ? 0.5 : 0;
  };
  let won = 0;

  if (board.length >= BOARD_SIZE - 1) {
    const rivers = board.length === BOARD_SIZE ? [board[BOARD_SIZE - 1]] : deck;
    const boards = rivers.map((river) => masksOf([...board, river]));
    for (const { a, b, masks, weight } of possible) {
      let sum = 0;
      let count = 0;
      for (let i = 0; i < rivers.length; i++) {
        if (rivers[i] === a || rivers[i] === b) continue;
        sum += result(masks, boards[i]);
        count++;
      }
      won += (weight * sum) / count;
    }
    return won / mass;
  }

  // Opposing hands are taken in proportion to their weight, not at random, so only the boards add noise.
  const rng = seededRng(SAMPLE_SEED);
  const base = masksOf(board);
  const full = new Int32Array(4);
  const missing = BOARD_SIZE - board.length;
  const drawn: Card[] = [];
  let next = 0;
  let covered = possible[0].weight;
  for (let n = 0; n < samples; n++) {
    while (covered < ((n + 0.5) / samples) * mass && next < possible.length - 1) covered += possible[++next].weight;
    const { a, b, masks } = possible[next];
    drawn.length = 0;
    while (drawn.length < missing) {
      const card = deck[rng.below(deck.length)];
      if (card !== a && card !== b && !drawn.includes(card)) drawn.push(card);
    }
    won += result(masks, fill(full, base, drawn, missing));
  }
  return won / samples;
}
