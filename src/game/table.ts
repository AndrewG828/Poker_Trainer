/**
 * The table between two hands: who sits there with how many chips, how the next
 * hand is dealt and what a finished one changes. Everything here is a plain
 * calculation; money that comes from or goes to the bank is moved by the session.
 */
import type { SeatProfile } from '@/brain/types';
import { flagsOf } from '@/coach/line';
import { newDeck, shuffle, type Rng } from '@/poker/cards';
import { replay } from '@/poker/script';
import type { Card, Cents, HandConfig, HandState, Hole } from '@/poker/types';
import { pickBots } from '@/store/bots';
import { stake } from '@/store/session';
import type { Bot, SavedSession, SeenPlay, TableSetup, TableTotals } from '@/store/types';

export const HERO = 0;
const HERO_ID = 'hero';
const HERO_NAME = 'You';

/** A bot with less than this share of the buy-in gets a full one. */
const SHORT = 0.4;
/** A bot with more than this many buy-ins starts again with one. */
const RICH = 2.5;

/** The store keeps every field of a table, also the ones it does not know. */
export interface Table extends SavedSession {
  readonly totals: TableTotals;
  /** The id of the hand that was dealt last, by which the history knows it. Null before the first one. */
  readonly lastHand: string | null;
}

export const buyInOf = ({ depth, bb }: TableSetup): Cents => Math.round(depth * bb);

/** `startedAt` tells tables apart, so no two may have the same. */
export function newTable(setup: TableSetup, startedAt: number, rng: Rng): Table {
  const buyIn = buyInOf(setup);
  return {
    setup,
    bots: pickBots(setup, rng),
    stacks: Array.from({ length: setup.players }, () => buyIn),
    // The button moves on before every hand, the first one included.
    button: rng.below(setup.players),
    handNumber: 0,
    boughtIn: buyIn,
    hands: 0,
    startedAt,
    script: null,
    totals: { net: 0, lossBb: 0, rated: 0, seen: {} },
    lastHand: null,
  };
}

/** A table from the store. Without its totals the chips still tell what was won. */
export function readTable(saved: SavedSession): Table {
  const { totals = { net: stake(saved) - saved.boughtIn, lossBb: 0, rated: 0, seen: {} } } = saved;
  return { ...saved, totals, lastHand: 'lastHand' in saved && typeof saved.lastHand === 'string' ? saved.lastHand : null };
}

export const profilesOf = (bots: readonly Bot[]): readonly SeatProfile[] => [
  { id: HERO_ID, style: 'human' },
  ...bots.map(({ id, style }) => ({ id, style })),
];

/** What the player can take along right now: in the middle of a hand, what is in the pot stays there. */
export const chipsOf = ({ stacks, script }: SavedSession): Cents => (script ? replay(script).players[HERO].stack : stacks[HERO]);

/** The chips everybody starts the next hand with. `bank` is what the player could still bring. */
export function nextStacks({ setup, stacks }: SavedSession, bank: Cents): readonly Cents[] {
  const full = buyInOf(setup);
  return stacks.map((stack, seat) => {
    if (seat === HERO) return setup.freshStacks ? Math.min(full, stack + bank) : stack;
    return setup.freshStacks || stack < SHORT * full || stack > RICH * full ? full : stack;
  });
}

/** The table with other chips in front of the player. What was brought and taken off again does not count as brought. */
export function withStacks(table: Table, stacks: readonly Cents[]): Table {
  const brought = stacks[HERO] - table.stacks[HERO];
  return { ...table, stacks, boughtIn: Math.max(0, table.boughtIn + brought) };
}

/**
 * The moment the table was opened and the number of the hand do not make an id unique: a table can go on from the same
 * hand twice, on two pages or after a backup. So four letters and digits are left to chance.
 */
const newId = ({ startedAt }: Table, number: number, rng: Rng): string =>
  [startedAt.toString(36), number, rng.below(36 ** 4).toString(36).padStart(4, '0')].join('-');

/** The table one hand further, and that hand. */
export function deal(table: Table, rng: Rng): { readonly table: Table; readonly config: HandConfig } {
  const { setup, bots, stacks } = table;
  const { players, bb } = setup;
  const button = (table.button + 1) % players;
  const number = table.handNumber + 1;
  const deck = shuffle(newDeck(), rng);
  const card = (): Card => deck.pop()!;
  /** The higher one first, as players say it. Which one came first means nothing, and this way it looks the same everywhere. */
  const hole = (): Hole => {
    const [a, b] = [card(), card()];
    return a > b ? [a, b] : [b, a];
  };
  const id = newId(table, number, rng);
  const people = [{ id: HERO_ID, name: HERO_NAME }, ...bots];
  return {
    table: { ...table, button, handNumber: number, lastHand: id },
    config: {
      id,
      number,
      button,
      sb: Math.max(1, Math.round(bb / 2)),
      bb,
      chip: Math.max(1, Math.round(bb / 10)),
      seats: people.map(({ id, name }, seat) => ({ id, name, stack: stacks[seat], hole: hole() })),
      runout: [card(), card(), card(), card(), card()],
    },
  };
}

const NOTHING_SEEN: SeenPlay = { hands: 0, entered: 0, raised: 0, bets: 0, calls: 0 };

function observed(seen: TableTotals['seen'], hand: HandState): TableTotals['seen'] {
  const opponents = hand.config.seats.slice(HERO + 1).map(({ id }, i): readonly [string, SeenPlay] => {
    const { hands, entered, raised, bets, calls } = seen[id] ?? NOTHING_SEEN;
    const flags = flagsOf(hand, HERO + 1 + i);
    return [
      id,
      {
        hands: hands + 1,
        entered: entered + Number(flags.vpip),
        raised: raised + Number(flags.pfr),
        bets: bets + flags.aggressive,
        calls: calls + flags.calls,
      },
    ];
  });
  return { ...seen, ...Object.fromEntries(opponents) };
}

/** The table after a hand that is over. */
export function settled(table: Table, hand: HandState): Table {
  const { totals } = table;
  return {
    ...table,
    stacks: hand.players.map(({ stack }) => stack),
    hands: table.hands + 1,
    script: null,
    totals: { ...totals, net: totals.net + (hand.result?.net[HERO] ?? 0), seen: observed(totals.seen, hand) },
  };
}

/** The table once the coach knows what a hand has cost. */
export function rated(table: Table, hand: number, lossBb: number): Table {
  const { totals } = table;
  return { ...table, totals: { ...totals, lossBb: totals.lossBb + lossBb, rated: Math.max(totals.rated, hand) } };
}
