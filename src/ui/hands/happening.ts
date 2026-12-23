/** The events of a hand as short sentences: under the table, and for screen readers. */
import { handName, listed } from '@/coach/words';
import { formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { positionOf } from '@/poker/rules';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { ActionKind, Cents, HandConfig, HandEvent } from '@/poker/types';

const HERO = 0;

/** "You raise", "Rook raises" */
const VERBS: Readonly<Record<ActionKind, readonly [you: string, other: string]>> = {
  fold: ['fold', 'folds'],
  check: ['check', 'checks'],
  call: ['call', 'calls'],
  bet: ['bet', 'bets'],
  raise: ['raise to', 'raises to'],
};

const STREETS = { 1: 'The flop comes', 2: 'The turn comes', 3: 'The river comes' } as const;

/** `event` null is the start of the hand. */
export function tell(event: HandEvent | null, config: HandConfig, units: AmountUnits['units']): string {
  const amount = (cents: Cents) => formatAmountWithUnit(cents, { units, bb: config.bb });
  const name = (seat: number) => (seat === HERO ? 'You' : config.seats[seat].name);
  if (!event) return `The cards are dealt, you are ${SEAT_NAMES[positionOf(config, HERO)].at}`;
  switch (event.t) {
    case 'action': {
      const { seat, action, added, allIn } = event;
      const verb = VERBS[action.kind][seat === HERO ? 0 : 1];
      const size = added === 0 ? '' : ` ${amount(action.kind === 'call' ? added : action.to)}`;
      return `${name(seat)} ${verb}${size}${allIn ? ', all-in' : ''}`;
    }
    case 'post':
      return `${name(event.seat)} ${event.seat === HERO ? 'post' : 'posts'} ${amount(event.amount)}`;
    case 'street':
      return STREETS[event.street];
    case 'refund':
      return `Nobody called the last ${amount(event.amount)}`;
    case 'reveal':
      return `${name(event.seat)} ${event.seat === HERO ? 'show' : 'shows'} ${handName(event.hole)}`;
    case 'award': {
      const { shares, amount: total } = event.pot;
      if (shares.length > 1) return `${listed(shares.map(({ seat }) => name(seat)))} split ${amount(total)}`;
      return `${name(shares[0].seat)} ${shares[0].seat === HERO ? 'win' : 'wins'} ${amount(total)}`;
    }
    case 'end':
      return 'The hand is over';
  }
}
