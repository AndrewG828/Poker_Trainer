import { useMemo } from 'react';
import { equities } from '@/poker/equity';
import { isOpen } from '@/poker/types';
import type { TableView } from '@/poker/types';
import type { FeltProps } from '@/ui/table/types';

/** Before the flop the boards are drawn at random: enough of them for whole percents, few enough to be done at once. */
const SAMPLES = 3000;

/**
 * Win chances of everybody still in the hand, as on television: while the last cards fall after an all-in, and all the
 * time when the player looks into everybody's cards. A hand that this device was not told has none, and then nobody has.
 */
export function useChances(view: TableView, open: boolean): FeltProps['chances'] {
  const live = view.seats.filter((s) => !s.folded).map((s) => s.seat);
  const isRunout = view.toAct < 0 && view.board.length < 5 && live.every((seat) => view.seats[seat].hole);
  const isUndecided = live.length > 1 && view.winners.length === 0;
  const key = isUndecided && ((open && isOpen(view.config)) || isRunout) ? live.join() : '';
  const { config } = view;
  const cards = view.board.length;
  return useMemo(() => {
    if (!key) return null;
    const seats = key.split(',').map(Number);
    const chances = equities(seats.map((seat) => config.seats[seat].hole), config.runout.slice(0, cards), SAMPLES);
    return Object.fromEntries(seats.map((seat, i) => [seat, chances[i]]));
  }, [key, cards, config]);
}
