/** What this device keeps of the tables with friends: who it is there, and the table that is open. */
import { replay } from '@/poker/script';
import { createSlot, localText } from '@/store/storage';
import { isCount, isFlag, isInteger, isRecord, isScript, isText, isTime, listOf, orMissing, orNull, shape, type Guard } from '@/store/validate';
import type { Book } from './dealer';
import type { PeerId } from './link';
import { cleanName, isSetup, SEAT_KEPT_MS, type FriendsSetup } from './protocol';

export interface SavedTable {
  readonly code: string;
  /** The device that deals. */
  readonly host: PeerId;
  /** Only on that device. */
  readonly book: Book | null;
  /** When this device was there last. */
  readonly seenAt: number;
}

export interface SavedFriends {
  /** Proves to the others that this is still the same device. */
  readonly key: string;
  readonly name: string;
  /** The last choice for a table. */
  readonly setup: FriendsSetup;
  readonly table: SavedTable | null;
}

export const FIRST_SETUP: FriendsSetup = { players: 6, depth: 100, bots: 'gto', hints: false };

/** Letters and digits that nobody mixes up when a code is read out. */
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 5;

const random = (count: number): readonly number[] => [...crypto.getRandomValues(new Uint32Array(count))];

export const newCode = (): string => random(CODE_LENGTH).map((x) => LETTERS[x % LETTERS.length]).join('');
/** What somebody has typed or pasted, as a code. It can still be too short. */
export const cleanCode = (text: string): string => [...text.toUpperCase()].filter((letter) => LETTERS.includes(letter)).slice(0, CODE_LENGTH).join('');
export const isCode = (text: string): boolean => text.length === CODE_LENGTH && cleanCode(text) === text;

const newKey = (): string => random(4).map((x) => x.toString(16).padStart(8, '0')).join('');

const isChair = shape<NonNullable<Book['chairs'][number]>>({ id: isText, name: isText, face: isCount, isBot: isFlag, chips: isCount, net: isInteger });
const isBookShape = shape<Book>({
  setup: isSetup,
  openedAt: isTime,
  chairs: listOf(orNull(isChair)),
  button: isCount,
  handNumber: isCount,
  hand: orNull(
    shape<NonNullable<Book['hand']>>({
      script: isScript,
      forced: orMissing(listOf(isCount)),
      seats: listOf(shape<NonNullable<Book['hand']>['seats'][number]>({ id: isText, face: isCount, isBot: isFlag, chair: isCount })),
    }),
  ),
  removed: listOf(isText),
});

/** A table that can really go on: every player of its hand has a chair. */
const isBook: Guard<Book> = (value): value is Book => {
  if (!isBookShape(value) || value.chairs.length !== value.setup.players) return false;
  const { hand, chairs } = value;
  if (!hand) return true;
  return hand.script.config.seats.length === hand.seats.length && (replay(hand.script).over || hand.seats.every(({ id, chair }) => chairs[chair]?.id === id));
};

const isTable = shape<SavedTable>({ code: (value): value is string => isText(value) && isCode(value), host: isText, book: orNull(isBook), seenAt: isTime });

/** Whoever deals finds their table again at any time. The others only as long as their seat is kept. */
const isStillThere = ({ book, seenAt }: SavedTable): boolean => book !== null || Date.now() - seenAt < SEAT_KEPT_MS;

const slot = createSlot<SavedFriends>(localText, {
  key: 'friends',
  version: 1,
  parse(data) {
    if (!isRecord(data) || !isText(data.key) || !/^[\da-f]{32}$/.test(data.key)) return null;
    return {
      key: data.key,
      name: isText(data.name) ? cleanName(data.name) : '',
      setup: isSetup(data.setup) ? data.setup : FIRST_SETUP,
      table: isTable(data.table) ? data.table : null,
    };
  },
});

/** Nothing is stored before the player has sat down with friends for the first time. */
let stranger: SavedFriends | null = null;

export function loadFriends(): SavedFriends {
  const saved = slot.read() ?? (stranger ??= { key: newKey(), name: '', setup: FIRST_SETUP, table: null });
  return saved.table && !isStillThere(saved.table) ? { ...saved, table: null } : saved;
}

export const saveFriends = (change: Partial<SavedFriends>): void => slot.write({ ...loadFriends(), ...change });

