/** What has been seen of an opponent, and what to do with it. */
import type { SeenPlay } from '@/game/types';

/** Hands it takes until shares mean something. */
const ENOUGH_HANDS = 15;
/** Bets, raises and calls after the flop, together. */
const ENOUGH_ACTIONS = 8;

/** Share of hands balanced play enters, by the number of players. */
const NORMAL_ENTRY: Readonly<Record<number, number>> = { 2: 0.75, 3: 0.42, 4: 0.33, 5: 0.28, 6: 0.25, 7: 0.22, 8: 0.2 };

export interface Seen {
  readonly hands: number;
  /** Shares of all hands. Null before the first one. */
  readonly enters: number | null;
  readonly raises: number | null;
  /** Bets and raises for every call after the flop. Null without a call. */
  readonly betsPerCall: number | null;
}

export function seenOf({ hands, entered, raised, bets, calls }: SeenPlay): Seen {
  return {
    hands,
    enters: hands > 0 ? entered / hands : null,
    raises: hands > 0 ? raised / hands : null,
    betsPerCall: calls > 0 ? bets / calls : null,
  };
}

/** How to play against what has been seen. It goes by the numbers alone: what the style of the bot asks for is said there. A person has none to go by. */
export function adviceAgainst({ hands, entered, raised, bets, calls }: SeenPlay, players: number, isPerson = false): string {
  if (hands < ENOUGH_HANDS) return `${hands > 0 ? 'Too few hands to be sure' : 'No hands seen yet'}. ${isPerson ? 'Balanced play is the best start.' : 'Go by their style for now.'}`;
  const looseness = entered / hands / (NORMAL_ENTRY[players] ?? 0.25);
  const raiseShare = entered > 0 ? raised / entered : 0;
  const isKnownLater = bets + calls >= ENOUGH_ACTIONS;
  const callsALot = isKnownLater && calls > bets;
  const betsALot = isKnownLater && bets > 3 * calls;

  if (looseness > 1.35) {
    if (raiseShare > 0.6 && !callsALot) return 'Plays and raises too many hands: wait for a good one, then call them down.';
    return 'Comes along with too much: bet your good hands bigger and leave out the bluffs.';
  }
  if (looseness < 0.65) return 'Enters very few hands: steal the blinds often, and fold when they fight back.';
  if (betsALot) return 'Bets most of the time after the flop: call a little wider with a pair.';
  if (callsALot) return 'Calls more than they bet: value bets earn more than bluffs, and their raises are real.';
  return 'These numbers look balanced: there is no habit to use yet.';
}
