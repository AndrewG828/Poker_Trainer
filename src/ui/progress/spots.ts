/** Where the player gives up the most: on which street, and in which seat. */
import type { ProgressReport } from '@/coach/types';
import type { Position, Street } from '@/poker/types';
import { ENOUGH_HANDS } from './play';

interface StreetCost {
  readonly street: Street;
  readonly per100: number;
}

export interface SeatCost {
  readonly position: Position;
  readonly hands: number;
  readonly per100: number;
}

export const streetCosts = ({ byStreet, hands }: ProgressReport): readonly StreetCost[] =>
  byStreet.map(({ street, lossBb }) => ({ street, per100: (100 * lossBb) / hands }));

/** The streets that make up at least half of the loss together, in the order they are played, and their share. Null when it is spread evenly. */
export function costlyStreets(costs: readonly StreetCost[]): { readonly streets: readonly Street[]; readonly share: number } | null {
  const total = costs.reduce((sum, { per100 }) => sum + per100, 0);
  if (total < 0.05) return null;
  const picked: StreetCost[] = [];
  let share = 0;
  for (const cost of costs.toSorted((a, b) => b.per100 - a.per100)) {
    picked.push(cost);
    share += cost.per100 / total;
    if (share >= 0.5) break;
  }
  return picked.length > 2 || (picked.length === 2 && share < 0.6) ? null : { streets: picked.map(({ street }) => street).toSorted((a, b) => a - b), share };
}

/** A seat with a handful of hands shows nothing but chance, so it is only named. */
export function seatCosts({ byPosition }: ProgressReport): { readonly known: readonly SeatCost[]; readonly unknown: readonly Position[] } {
  const isKnown = ({ hands }: { readonly hands: number }): boolean => hands >= ENOUGH_HANDS;
  return {
    known: byPosition.filter(isKnown).map(({ position, hands, lossBb }) => ({ position, hands, per100: (100 * lossBb) / hands })),
    unknown: byPosition.filter((seat) => !isKnown(seat)).map(({ position }) => position),
  };
}
