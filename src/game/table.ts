/**
 * The table between two hands: who sits there with how many chips, how the next
 * hand is dealt and what a finished one changes. Everything here is a plain
 * calculation; money that comes from or goes to the bank is moved by the session.
 */
import type { SeatProfile } from '@/brain/types';
import { flagsOf } from '@/coach/line';
import { newDeck, shuffle, type Rng } from '@/poker/cards';
import { replay } from '@/poker/script';
import type { Card, Cents, HandConfig, HandState } from '@/poker/types';
import { pickBots } from '@/store/bots';
import type { Bot, SavedSession, TableSetup } from '@/store/types';
import { isCount, isInteger, isNumber, isRecord } from '@/store/validate';
import type { SeenPlay } from './types';

export const HERO = 0;
const HERO_ID = 'hero';
const HERO_NAME = 'You';

/** A bot with less than this share of the buy-in gets a full one. */
const SHORT = 0.4;
/** A bot with more than this many buy-ins starts again with one. */
const RICH = 2.5;

/** What has happened since the table was opened. */
interface Totals {
  readonly net: Cents;
  readonly lossBb: number;
  /** Number of the last hand that is part of `lossBb`: the coach needs a moment longer than the money. */
  readonly rated: number;
  readonly seen: Readonly<Record<string, SeenPlay>>;
}

/** The store keeps every field of a table, also the ones it does not know. That way the totals survive a reload. */
export interface Table extends SavedSession {
  readonly totals: Totals;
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
  };
}

const isSeenPlay = (value: unknown): value is SeenPlay =>
  isRecord(value) && [value.hands, value.entered, value.raised, value.bets, value.calls].every(isCount);

/** A table from the store. Without usable totals the chips still tell what was won. */
export function readTable(saved: SavedSession): Table {
  const { net, lossBb, rated, seen } = 'totals' in saved && isRecord(saved.totals) ? saved.totals : {};
  const stack = saved.script ? saved.script.config.seats[HERO].stack : saved.stacks[HERO];
  return {
    ...saved,
    totals: {
      net: isInteger(net) ? net : stack - saved.boughtIn,
      lossBb: isNumber(lossBb) ? lossBb : 0,
      rated: isCount(rated) ? rated : 0,
      seen: isRecord(seen) ? Object.fromEntries(Object.entries(seen).flatMap(([id, play]) => (isSeenPlay(play) ? [[id, play]] : []))) : {},
    },
  };
}

/** The number of a hand is part of its id, and the moment the table was opened makes it unique for good. */
export const handId = ({ startedAt, handNumber }: SavedSession): string => `${startedAt.toString(36)}-${handNumber}`;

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

/** The table one hand further, and that hand. */
export function deal(table: Table, rng: Rng): { readonly table: Table; readonly config: HandConfig } {
  const { setup, bots, stacks } = table;
  const { players, bb } = setup;
  const next = { ...table, button: (table.button + 1) % players, handNumber: table.handNumber + 1 };
  const deck = shuffle(newDeck(), rng);
  const card = (): Card => deck.pop()!;
  const people = [{ id: HERO_ID, name: HERO_NAME }, ...bots];
  return {
    table: next,
    config: {
      id: handId(next),
      number: next.handNumber,
      button: next.button,
      sb: Math.max(1, Math.round(bb / 2)),
      bb,
      chip: Math.max(1, Math.round(bb / 10)),
      seats: people.map(({ id, name }, seat) => ({ id, name, stack: stacks[seat], hole: [card(), card()] })),
      runout: [card(), card(), card(), card(), card()],
    },
  };
}

const NOTHING_SEEN: SeenPlay = { hands: 0, entered: 0, raised: 0, bets: 0, calls: 0 };

function observed(seen: Totals['seen'], hand: HandState): Totals['seen'] {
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
