/** Helpers for tests: hands in short notation, and slow but obviously correct models to check the real code against. */
import { cardName, newDeck, parseCards, rankOf, seededRng, shuffle, suitOf, type Rng } from './cards';
import { act, createHand, legal, MAX_PLAYERS, MIN_PLAYERS } from './rules';
import type { Action, Card, Cents, HandConfig, HandEvent, HandState, Hole, Legal } from './types';

export interface DealOptions {
  readonly button?: number;
  readonly sb?: Cents;
  readonly bb?: Cents;
  /** By seat, "Ah Kd". Missing entries get cards from the rest of the deck. */
  readonly holes?: readonly (string | undefined)[];
  /** Up to five cards; the rest comes from the deck. */
  readonly board?: string;
  /** Shuffles the cards that are not given. */
  readonly rng?: Rng;
}

const pair = (cards: readonly Card[]): Hole => [cards[0], cards[1]];

/** A hand with these stacks, by default at blinds of 100/200 with the button in seat 0. */
export function deal(stacks: readonly Cents[], options: DealOptions = {}): HandConfig {
  const { button = 0, sb = 100, bb = 200, holes = [], board = '', rng = seededRng(1) } = options;
  const given = [...holes.flatMap((hole) => (hole ? parseCards(hole) : [])), ...parseCards(board)];
  const rest = shuffle(newDeck(), rng).filter((card) => !given.includes(card));
  const seats = stacks.map((stack, seat) => {
    const hole = holes[seat] ? parseCards(holes[seat]) : rest.splice(0, 2);
    const id = seat === 0 ? 'hero' : `bot-${seat}`;
    return { id, name: seat === 0 ? 'You' : `Bot ${seat}`, stack, hole: pair(hole) };
  });
  const [a, b, c, d, e] = [...parseCards(board), ...rest];
  return { id: 'test', number: 1, button, sb, bb, chip: Math.max(1, Math.round(bb / 10)), seats, runout: [a, b, c, d, e] };
}

/** One action in short notation: f fold, x check, c call, a all-in, or the total to bet or raise to. */
function parseAction(options: Legal, word: string): Action {
  const { fold, check, call, raise } = options;
  const action =
    word === 'f' ? fold : word === 'x' ? check : word === 'c' ? call : raise && { kind: raise.kind, to: word === 'a' ? raise.max : Number(word) };
  if (!action) throw new Error(`"${word}" is not possible here: ${JSON.stringify(options)}`);
  return action;
}

/** Plays a line such as "c 600 f c | x 400 c"; bars are only for reading. */
export const play = (state: HandState, line: string): HandState =>
  line
    .split(/[\s|]+/)
    .filter(Boolean)
    .reduce((s, word) => {
      const options = legal(s);
      if (!options) throw new Error(`Nobody has to act, but the line goes on with "${word}"`);
      return act(s, parseAction(options, word));
    }, state);

/** Creates and plays a hand in one go. */
export const playHand = (stacks: readonly Cents[], line: string, options?: DealOptions): HandState =>
  play(createHand(deal(stacks, options)), line);

/** An event as a short line: "0 sb 100", "2 raise 600", "flop Ah Kd 7c", "refund 1 400", "award 0:600 2:600". */
export function describeEvent(e: HandEvent): string {
  switch (e.t) {
    case 'post':
      return `${e.seat} ${e.blind} ${e.amount}`;
    case 'action':
      return `${e.seat} ${e.action.kind}${e.added > 0 ? ` ${e.action.to}` : ''}${e.allIn ? ' all-in' : ''}`;
    case 'street':
      return `${['', 'flop', 'turn', 'river'][e.street]} ${e.cards.map(cardName).join(' ')}`;
    case 'refund':
      return `refund ${e.seat} ${e.amount}`;
    case 'reveal':
      return `reveal ${e.seat}`;
    case 'award':
      return `award ${e.pot.shares.map((share) => `${share.seat}:${share.amount}`).join(' ')}`;
    case 'end':
      return 'end';
  }
}

export const trace = (state: HandState): string[] => state.events.map(describeEvent);

/* ------------------------------------------------------------------ */
/* Random hands                                                        */
/* ------------------------------------------------------------------ */

/** Two to eight players; about a third of the stacks are shorter than three big blinds. */
export function randomConfig(rng: Rng): HandConfig {
  const players = MIN_PLAYERS + rng.below(MAX_PLAYERS - MIN_PLAYERS + 1);
  const [sb, bb] = [[1, 2], [2, 5], [5, 10], [10, 20], [10, 30], [7, 7]][rng.below(6)];
  const stacks = Array.from({ length: players }, () => {
    const depth = [3 * bb, 20 * bb, 20 * bb, 150 * bb][rng.below(4)];
    return 1 + rng.below(depth);
  });
  return deal(stacks, { button: rng.below(players), sb, bb, rng });
}

/** Any legal action. `boldness` 0..1 is the chance to raise where that is possible. */
export function randomAction({ fold, check, call, raise }: Legal, rng: Rng, boldness: number): Action {
  if (raise && rng.unit() < boldness) {
    const { kind, min, max } = raise;
    const sizes = [min, max, min + rng.below(max - min + 1), Math.min(max, 2 * min)];
    return { kind, to: sizes[rng.below(sizes.length)] };
  }
  const quiet = rng.unit() < 0.25 ? fold : (check ?? call);
  return quiet!;
}

/** Plays a random hand to its end and returns every state on the way, the first one included. */
export function randomHand(rng: Rng): HandState[] {
  const boldness = rng.unit() * 0.6;
  const states = [createHand(randomConfig(rng))];
  for (let options = legal(states[0]); options; options = legal(states[states.length - 1])) {
    states.push(act(states[states.length - 1], randomAction(options, rng, boldness)));
    if (states.length > 2_000) throw new Error('The betting does not end');
  }
  return states;
}

/* ------------------------------------------------------------------ */
/* Independent models                                                  */
/* ------------------------------------------------------------------ */

/** Five cards, highest first, read the way a person reads them. Same number format as `score`. */
function naiveScore5(cards: readonly Card[]): number {
  const [a, b, c, d, e] = cards.map(rankOf);
  const value = (category: number, ...ranks: number[]): number =>
    ranks.reduce((total, rank, i) => total + rank * 16 ** (4 - i), category * 16 ** 5);
  const flush = cards.every((card) => suitOf(card) === suitOf(cards[0]));
  if (a === 12 && b === 3 && c === 2 && d === 1 && e === 0) return value(flush ? 8 : 4, 3);
  if (a - b === 1 && b - c === 1 && c - d === 1 && d - e === 1) return value(flush ? 8 : 4, a);
  if (a === d) return value(7, a, e);
  if (b === e) return value(7, b, a);
  if (a === c && d === e) return value(6, a, d);
  if (a === b && c === e) return value(6, c, a);
  if (flush) return value(5, a, b, c, d, e);
  if (a === c) return value(3, a, d, e);
  if (b === d) return value(3, b, a, e);
  if (c === e) return value(3, c, a, b);
  if (a === b && c === d) return value(2, a, c, e);
  if (a === b && d === e) return value(2, a, d, c);
  if (b === c && d === e) return value(2, b, d, a);
  if (a === b) return value(1, a, c, d, e);
  if (b === c) return value(1, b, a, d, e);
  if (c === d) return value(1, c, a, b, e);
  if (d === e) return value(1, d, a, b, c);
  return value(0, a, b, c, d, e);
}

/** The best five of five to seven cards, by trying all of them. */
export function naiveScore(cards: readonly Card[]): number {
  let hands = [[...cards].sort((a, b) => rankOf(b) - rankOf(a))];
  // Take cards away one at a time, always behind the last one taken, so that every five come up once.
  let from = [0];
  while (hands[0].length > 5) {
    const next: Card[][] = [];
    const nextFrom: number[] = [];
    hands.forEach((hand, h) => {
      for (let i = from[h]; i < hand.length; i++) {
        next.push([...hand.slice(0, i), ...hand.slice(i + 1)]);
        nextFrom.push(i);
      }
    });
    hands = next;
    from = nextFrom;
  }
  return Math.max(...hands.map(naiveScore5));
}

/** Who gets what, decided one cent at a time: every cent belongs to the live players who put in at least that much. */
export function naivePots(totals: readonly Cents[], folded: readonly boolean[]): { amount: Cents; eligible: number[] }[] {
  const pots: { amount: Cents; eligible: number[] }[] = [];
  for (let cent = 1; cent <= Math.max(...totals); cent++) {
    const amount = totals.filter((total) => total >= cent).length;
    const eligible = totals.flatMap((total, seat) => (total >= cent && !folded[seat] ? [seat] : []));
    const last = pots.at(-1);
    if (last && (eligible.length === 0 || eligible.join() === last.eligible.join())) last.amount += amount;
    else pots.push({ amount, eligible });
  }
  return pots;
}
