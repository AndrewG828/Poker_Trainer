/** Which decisions a bot takes more time over. The answer depends on the betting alone, never on the cards. */
import { legal } from '@/poker/rules';
import { potFraction } from '@/poker/sizing';
import type { Action, HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';

/** From this share of the pot on, a bet on the river is a large one. */
const LARGE_BET = 0.75;

const isAggressive = ({ kind }: Action): boolean => kind === 'bet' || kind === 'raise';

/** The last bet or raise on this street: how large it was, and whether it was all-in. */
function facedBet({ config, events, street }: HandState): { readonly size: number; readonly isAllIn: boolean } | null {
  const index = events.findLastIndex((e) => e.t === 'action' && e.street === street && isAggressive(e.action));
  const bet = events[index];
  if (bet?.t !== 'action') return null;
  const { pot, seats } = viewAt(config, events, index);
  const highest = Math.max(...seats.map((seat) => seat.bet));
  const matched = highest - seats[bet.seat].bet;
  return { size: (bet.action.to - highest) / (pot + matched), isAllIn: bet.allIn };
}

/** An all-in, or a large bet on the river, made or faced. */
export function isBig(state: HandState, action: Action): boolean {
  const options = legal(state);
  if (!options) return false;
  const { stack, bet } = state.players[state.toAct];
  const isRiver = state.street === 3;
  if (options.toCall > 0) {
    const faced = facedBet(state);
    if (faced?.isAllIn || options.toCall === stack || (isRiver && faced && faced.size >= LARGE_BET)) return true;
  }
  if (!isAggressive(action)) return false;
  return action.to === bet + stack || action.to === options.raise?.max || (isRiver && potFraction(state, action.to) >= LARGE_BET);
}
