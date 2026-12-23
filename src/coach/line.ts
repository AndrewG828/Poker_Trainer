/** What a player did in a hand, read from its public events the way poker trackers count it. */
import { applyEvent, beforeFirstEvent, legal } from '@/poker/rules';
import type { Action, HandState, Street } from '@/poker/types';
import type { HandFlags } from './types';

export interface Step {
  readonly seat: number;
  readonly street: Street;
  readonly action: Action;
  /** Index into `HandState.events`. */
  readonly event: number;
  /** The table just before this action. Only `events` and `result` are those of the whole hand. */
  readonly before: HandState;
}

/** All actions of a hand in order. */
export function steps(state: HandState): readonly Step[] {
  let table = beforeFirstEvent(state.config);
  return state.events.flatMap((e, event) => {
    const before = { ...state, ...table };
    table = applyEvent(state.config, table, e);
    return e.t === 'action' ? [{ seat: e.seat, street: e.street, action: e.action, event, before }] : [];
  });
}

export const isAggressive = ({ action }: Step): boolean => action.kind === 'bet' || action.kind === 'raise';

/**
 * Preflop raises before every step, and who made the first and the last one.
 * Calling the big blind is not a raise, an all-in for less than a full raise is.
 */
interface Raises {
  readonly count: number;
  readonly first: number;
  readonly last: number;
}

function preflopFlags(all: readonly Step[], seat: number): Pick<HandFlags, 'vpip' | 'pfr' | 'threeBet' | 'foldToThreeBet'> & { readonly raiser: number } {
  let raises: Raises = { count: 0, first: -1, last: -1 };
  let vpip = false;
  let pfr = false;
  let threeBet: boolean | null = null;
  let foldToThreeBet: boolean | null = null;
  for (const step of all) {
    if (step.street !== 0) break;
    const { kind } = step.action;
    if (step.seat === seat) {
      const couldRaise = legal(step.before)?.raise != null;
      if (raises.count === 1 && raises.last !== seat && couldRaise) threeBet ??= isAggressive(step);
      if (raises.count === 2 && raises.first === seat && raises.last !== seat) foldToThreeBet ??= kind === 'fold';
      // A check in the big blind costs nothing, so it is not voluntary money. Completing the small blind is.
      vpip ||= kind === 'call' || isAggressive(step);
      pfr ||= isAggressive(step);
    }
    if (isAggressive(step)) {
      raises = { count: raises.count + 1, first: raises.count === 0 ? step.seat : raises.first, last: step.seat };
    }
  }
  return { vpip, pfr, threeBet, foldToThreeBet, raiser: raises.last };
}

/** The continuation bet: the last raiser before the flop makes the first bet on it. */
function flopFlags(all: readonly Step[], seat: number, raiser: number): Pick<HandFlags, 'cbet' | 'foldToCbet'> {
  let bets = 0;
  let isCbet = false;
  let cbet: boolean | null = null;
  let foldToCbet: boolean | null = null;
  for (const step of all) {
    if (step.street !== 1) continue;
    if (step.seat === seat) {
      if (seat === raiser && bets === 0) cbet ??= isAggressive(step);
      if (seat !== raiser && bets === 1 && isCbet) foldToCbet ??= step.action.kind === 'fold';
    }
    if (isAggressive(step)) {
      bets++;
      isCbet = bets === 1 && step.seat === raiser;
    }
  }
  return { cbet, foldToCbet };
}

export function flagsOf(state: HandState, seat: number): HandFlags {
  const all = steps(state);
  const { raiser, ...preflop } = preflopFlags(all, seat);
  const own = all.filter((step) => step.seat === seat && step.street > 0);
  const foldedAt = all.find((step) => step.seat === seat && step.action.kind === 'fold');
  const wentToShowdown = state.result?.showdown === true && !foldedAt;
  return {
    ...preflop,
    ...flopFlags(all, seat, raiser),
    sawFlop: state.board.length >= 3 && foldedAt?.street !== 0,
    wentToShowdown,
    wonShowdown: wentToShowdown && state.result?.winners.includes(seat) === true,
    aggressive: own.filter(isAggressive).length,
    calls: own.filter((step) => step.action.kind === 'call').length,
  };
}
