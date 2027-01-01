/**
 * What the devices at a table with friends say to each other. One of them deals: it alone knows all cards, plays the bots
 * and decides what happens. It tells everybody how things stand (`TableNews`) and each player their own cards (`Dealt`),
 * and the others tell it what they want (`PlayerNews`).
 *
 * Everything that arrives is checked here, because anybody with the code of the table could have sent it.
 */
import { legal } from '@/poker/rules';
import type { Action, Card, Cents, HandState, Hole } from '@/poker/types';
import type { OpponentMix } from '@/store/types';
import { isAmount, isCards, isCount, isFlag, isHole, isInteger, isPlayers, isText, listOf, oneOf, orMissing, orNull, shape, type Guard } from '@/store/validate';
import type { PeerId } from './link';

const VERSION = 1;

export interface FriendsSetup {
  /** Seats at the table, 2 to 8. */
  readonly players: number;
  /** What everybody starts with, in big blinds. */
  readonly depth: number;
  /** Who sits on the seats that are left, or nobody. */
  readonly bots: Exclude<OpponentMix, 'adaptive'> | 'none';
  /** Whether the coach may be asked in the middle of a hand. */
  readonly hints: boolean;
}

/** The chips are only for this table, so there is nothing to choose. */
export const BIG_BLIND: Cents = 200;

/** After this long without a connection a seat is free again. */
export const SEAT_KEPT_MS = 10 * 60_000;

export type Place =
  /** Has a seat, and is dealt in. */
  | 'seated'
  /** Has a seat, but does not answer or takes a break. */
  | 'away'
  /** Has a seat, but no connection. */
  | 'gone'
  /** Gets a seat after this hand. */
  | 'next'
  /** There is no seat left. */
  | 'waiting';

export interface PersonNews {
  /** The device of a person, or the id of a bot. */
  readonly id: string;
  readonly name: string;
  /** Whose colours they have: an index into the roster of the bots. */
  readonly face: number;
  readonly isBot: boolean;
  readonly place: Place;
  readonly chips: Cents;
  /** Won or lost since they sat down. */
  readonly net: Cents;
}

/** What everybody may know about a hand. */
export interface HandNews {
  readonly id: string;
  readonly number: number;
  /** Index into `seats`. */
  readonly button: number;
  readonly bb: Cents;
  /** Clockwise. */
  readonly seats: readonly (Pick<PersonNews, 'id' | 'name' | 'face' | 'isBot'> & { readonly stack: Cents })[];
  readonly board: readonly Card[];
  /** One word for each action, see `wordFor`. */
  readonly actions: readonly string[];
  /** Indexes of the actions that the table has played for somebody who did not answer. */
  readonly forced?: readonly number[];
  /** Cards that were turned over. */
  readonly shown: readonly { readonly seat: number; readonly hole: Hole }[];
}

export interface TableNews {
  readonly v: typeof VERSION;
  readonly setup: FriendsSetup;
  readonly people: readonly PersonNews[];
  /** The hand that was dealt last, running or over. */
  readonly hand: HandNews | null;
  /** Who has seen enough of the last hand. */
  readonly ready: readonly PeerId[];
  /** ms until the next hand is dealt, whoever is ready then. Null while there is no hurry. */
  readonly nextIn: number | null;
  /** Who has been taken off the table. */
  readonly removed: readonly PeerId[];
  /** The table is gone for good. */
  readonly isClosed: boolean;
}

/** For one player alone. */
export interface Dealt {
  readonly hand: string;
  readonly hole: Hole;
}

export interface PlayerNews {
  readonly v: typeof VERSION;
  readonly name: string;
  /** What they do as the `index`-th action of a hand. */
  readonly move: { readonly hand: string; readonly index: number; readonly word: string } | null;
  /** The last hand they have seen enough of. */
  readonly ready: string | null;
  readonly isAway: boolean;
  /** Higher each time they come back, so that the dealer sees somebody is there again. */
  readonly awake: number;
  readonly isLeaving: boolean;
}

export const tableNews = (news: Omit<TableNews, 'v'>): TableNews => ({ v: VERSION, ...news });
/** The last news of a table, from whoever has opened it. */
export const closedNews = (setup: FriendsSetup): TableNews => tableNews({ setup, people: [], hand: null, ready: [], nextIn: null, removed: [], isClosed: true });
export const playerNews = (news: Omit<PlayerNews, 'v'>): PlayerNews => ({ v: VERSION, ...news });

/* ---- actions as words ---- */

/** "f" fold, "k" check, "c" call, "b400" bet or raise to 400. */
export const wordFor = ({ kind, to }: Action): string => (kind === 'fold' ? 'f' : kind === 'check' ? 'k' : kind === 'call' ? 'c' : `b${to}`);

/** Null when the player whose turn it is cannot do that. */
export function actionFor(state: HandState, word: string): Action | null {
  const options = legal(state);
  if (!options) return null;
  if (word === 'f') return options.fold;
  if (word === 'k') return options.check;
  if (word === 'c') return options.call;
  const to = Number(/^b(\d+)$/.exec(word)?.[1]);
  const { raise } = options;
  return raise && to >= raise.min && to <= raise.max ? { kind: raise.kind, to } : null;
}

/* ---- checks ---- */

export const LONGEST_NAME = 16;

/** A name as it can stand on a plate. Empty when nothing is left of it. */
export const cleanName = (name: string): string =>
  [...name.replace(/[\p{C}\p{Z}\s\u115f\u1160\u2800\u3164\uffa0]+/gu, ' ').trim()].slice(0, LONGEST_NAME).join('').trim();

const isVersion = (value: unknown): value is typeof VERSION => value === VERSION;
const isShort = (value: unknown): value is string => isText(value) && value.length > 0 && value.length <= 64;
const isName = (value: unknown): value is string => isText(value) && value !== '' && cleanName(value) === value;
const isWord = (value: unknown): value is string => isText(value) && /^([fkc]|b\d{1,12})$/.test(value);
const atMost =
  <T>(count: number, guard: Guard<readonly T[]>): Guard<readonly T[]> =>
  (value): value is readonly T[] =>
    Array.isArray(value) && value.length <= count && guard(value);

export const isSetup = shape<FriendsSetup>({
  players: isPlayers,
  depth: isAmount,
  bots: oneOf<FriendsSetup['bots']>({ none: true, gto: true, mixed: true, friendly: true }),
  hints: isFlag,
});

const isPerson = shape<PersonNews>({
  id: isShort,
  name: isName,
  face: isCount,
  isBot: isFlag,
  place: oneOf<Place>({ seated: true, away: true, gone: true, next: true, waiting: true }),
  chips: isCount,
  net: isInteger,
});

const isHand = shape<HandNews>({
  id: isShort,
  number: isCount,
  button: isCount,
  bb: isAmount,
  seats: atMost(8, listOf(shape<HandNews['seats'][number]>({ id: isShort, name: isName, face: isCount, isBot: isFlag, stack: isAmount }))),
  board: atMost(5, isCards),
  actions: atMost(2000, listOf(isWord)),
  forced: orMissing(atMost(2000, listOf(isCount))),
  shown: atMost(8, listOf(shape<HandNews['shown'][number]>({ seat: isCount, hole: isHole }))),
});

const isTableNews = shape<TableNews>({
  v: isVersion,
  setup: isSetup,
  people: atMost(24, listOf(isPerson)),
  hand: orNull(isHand),
  ready: atMost(24, listOf(isShort)),
  nextIn: orNull(isCount),
  removed: atMost(24, listOf(isShort)),
  isClosed: isFlag,
});

const isDealt = shape<Dealt>({ hand: isShort, hole: isHole });

const isPlayerNews = shape<PlayerNews>({
  v: isVersion,
  name: isName,
  move: orNull(shape<NonNullable<PlayerNews['move']>>({ hand: isShort, index: isCount, word: isWord })),
  ready: orNull(isShort),
  isAway: isFlag,
  awake: isCount,
  isLeaving: isFlag,
});

const reader =
  <T>(guard: Guard<T>) =>
  (value: unknown): T | null =>
    guard(value) ? value : null;

export const readTableNews = reader(isTableNews);
export const readDealt = reader(isDealt);
export const readPlayerNews = reader(isPlayerNews);
