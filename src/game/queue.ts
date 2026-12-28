/** Decisions the player makes before it is their turn, and whether they still fit. */
import type { Action, Cents, Legal, TableView } from '@/poker/types';
import type { Queued } from './types';

/** What it costs the player to stay in, going by what is on screen. The same rule as for `Legal.toCall`. */
export function priceOn({ config, street, seats }: TableView): Cents {
  const [hero, ...others] = seats;
  const highest = Math.max(street === 0 ? config.bb : 0, ...seats.map(({ bet }) => bet));
  const deepest = Math.max(0, ...others.map(({ folded, bet, stack }) => (folded ? 0 : bet + stack)));
  return Math.max(0, Math.min(hero.stack, Math.min(highest, deepest) - hero.bet));
}

/** Whether the player can still be asked for a decision in this hand, going by what is on screen. */
export function canBeAsked(view: TableView): boolean {
  const [hero, ...others] = view.seats;
  if (view.over || hero.folded || hero.stack === 0) return false;
  // When all others are all-in, or will be if they call, there is nothing to decide but the last price.
  return priceOn(view) > 0 || others.some(({ folded, stack, bet }) => !folded && stack > 0 && stack + bet > hero.bet);
}

/** Checking and calling are meant for the price on screen, the other two for any. */
export function fits(queued: Queued, view: TableView): boolean {
  if (queued.kind === 'check') return priceOn(view) === 0;
  if (queued.kind === 'call') return queued.price > 0 && queued.price === priceOn(view);
  return true;
}

export const isForOneStreet = ({ kind }: Queued): boolean => kind === 'check' || kind === 'call';

/** What the decision comes to now that it is the player's turn. Null when it does not fit any more. */
export function answerWith(queued: Queued, { toCall, fold, check, call }: Legal): Action | null {
  switch (queued.kind) {
    case 'check-fold':
      return check ?? fold;
    case 'check':
      return check;
    case 'call':
      return toCall === queued.price ? call : null;
    case 'call-any':
      return call ?? check;
  }
}
