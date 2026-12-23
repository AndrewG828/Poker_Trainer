/** Which situations the drill can deal. */
import type { Line } from '@/brain/types';
import type { Pattern } from '../book';
import { orderOf, raisesIn, waitingAfter } from '../line';
import { facingRaise, facingReraise, firstIn } from '../questions';

/** Every decision before the flop belongs to exactly one of these, so that results can be compared. */
export type Kind = 'first' | 'raise' | 'blinds' | 'reraise';

export const KINDS: readonly Kind[] = ['first', 'raise', 'blinds', 'reraise'];

/** The kind of the decision after a line that somebody has to act on. */
export function kindOf(players: number, line: Line): Kind {
  if (raisesIn(line) > 1) return 'reraise';
  const seat = waitingAfter(players, line)?.[0];
  // Heads-up the button also posts a blind, but it plays like a button.
  if (seat === 'SB' || seat === 'BB') return 'blinds';
  return raisesIn(line) === 1 ? 'raise' : 'first';
}

interface Plan {
  readonly pattern: Pattern;
  /** How often it is dealt compared with the others of its kind. */
  readonly weight: number;
}

/** Situations that come up now and then: known, but no daily bread. */
const RARE = 0.3;

/** All situations of a kind, at a table of any size. Not every one of them has a chart. */
export function plansFor(kind: Kind, players: number): readonly Plan[] {
  const plans: Plan[] = [];
  const add = (pattern: Pattern, weight = 1) => plans.push({ pattern, weight });
  const seats = orderOf(players).map((_, seat) => seat);
  const last = players - 1;
  /** Seats before the small blind. */
  const early = seats.slice(0, Math.max(1, players - 2));
  const isRing = players > 2;

  switch (kind) {
    case 'first':
      early.forEach((seat) => add(firstIn(seat)));
      break;
    case 'raise':
      for (const hero of early) {
        for (const raiser of seats.slice(0, hero)) {
          add(facingRaise(raiser, hero));
          for (let caller = raiser + 1; caller < hero; caller++) add(calledBy(caller, facingRaise(raiser, hero)), RARE / hero);
        }
      }
      break;
    case 'blinds':
      if (isRing) add(firstIn(last - 1), 2);
      add(`${firstIn(isRing ? last - 1 : 0)}c`);
      if (isRing) add(`${firstIn(last - 1)}cR`, RARE);
      for (const hero of isRing ? [last - 1, last] : [last]) {
        for (const raiser of seats.slice(0, hero)) add(facingRaise(raiser, hero), hero === last ? 1 : 0.7);
      }
      break;
    case 'reraise':
      for (const opener of seats.slice(0, last)) {
        for (const other of seats.slice(opener + 1)) {
          add(facingReraise(opener, other, players));
          // One raise more, and it is the other one's turn again.
          add(`${facingReraise(opener, other, players)}R`, RARE);
        }
      }
      break;
  }
  return plans;
}

/** The same line with one of the folds after the raise turned into a call. */
const calledBy = (seat: number, pattern: Pattern): Pattern => `${pattern.slice(0, seat)}c${pattern.slice(seat + 1)}`;
