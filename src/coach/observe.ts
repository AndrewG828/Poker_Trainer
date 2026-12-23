/** What anybody at the table could have written down about a player. Plain data, so it can be stored as it is. */
import type { HandState } from '@/poker/types';
import { flagsOf } from './line';

/** Counters since the player sat down. */
export interface SeatStats {
  readonly hands: number;
  /** Hands in which the player had to act before the flop, which is all of them but the walks. */
  readonly entries: number;
  /** Hands with voluntary money before the flop, and hands with a raise there. */
  readonly vpip: number;
  readonly pfr: number;
  readonly threeBets: number;
  readonly threeBetChances: number;
  /** Bets and raises after the flop, and calls after the flop. */
  readonly aggressive: number;
  readonly calls: number;
  readonly flops: number;
  readonly showdowns: number;
  readonly showdownsWon: number;
}

export const NO_STATS: SeatStats = {
  hands: 0,
  entries: 0,
  vpip: 0,
  pfr: 0,
  threeBets: 0,
  threeBetChances: 0,
  aggressive: 0,
  calls: 0,
  flops: 0,
  showdowns: 0,
  showdownsWon: 0,
};

const actedPreflop = (state: HandState, seat: number): boolean =>
  state.events.some((e) => e.t === 'action' && e.seat === seat && e.street === 0);

/** The counters after one more finished hand. */
export function observe(stats: SeatStats | undefined, state: HandState, seat: number): SeatStats {
  const before = stats ?? NO_STATS;
  const flags = flagsOf(state, seat);
  return {
    hands: before.hands + 1,
    entries: before.entries + Number(actedPreflop(state, seat)),
    vpip: before.vpip + Number(flags.vpip),
    pfr: before.pfr + Number(flags.pfr),
    threeBets: before.threeBets + Number(flags.threeBet === true),
    threeBetChances: before.threeBetChances + Number(flags.threeBet !== null),
    aggressive: before.aggressive + flags.aggressive,
    calls: before.calls + flags.calls,
    flops: before.flops + Number(flags.sawFlop),
    showdowns: before.showdowns + Number(flags.wentToShowdown),
    showdownsWon: before.showdownsWon + Number(flags.wonShowdown),
  };
}

/** Shares 0..1 for display. Null as long as there was no chance to do it. */
export interface SeatRates {
  readonly vpip: number | null;
  readonly pfr: number | null;
  readonly threeBet: number | null;
  /** Bets and raises among all bets, raises and calls after the flop. */
  readonly aggression: number | null;
  /** Hands shown down among flops seen, and hands won among those. */
  readonly showdown: number | null;
  readonly showdownWon: number | null;
}

const share = (count: number, of: number): number | null => (of > 0 ? count / of : null);

export const seatRates = (s: SeatStats): SeatRates => ({
  vpip: share(s.vpip, s.entries),
  pfr: share(s.pfr, s.entries),
  threeBet: share(s.threeBets, s.threeBetChances),
  aggression: share(s.aggressive, s.aggressive + s.calls),
  showdown: share(s.showdowns, s.flops),
  showdownWon: share(s.showdownsWon, s.showdowns),
});
