/** What a stored summary says about a hand, in a few words. */
import type { DecisionSummary, Grade, HandSummary } from '@/coach/types';
import type { Card, Position, Street } from '@/poker/types';

const ORDER: readonly Grade[] = ['best', 'good', 'inaccuracy', 'mistake', 'blunder'];

/** The grade the hand is remembered by. Null when there was nothing to decide. */
export function worstGrade({ decisions }: HandSummary): Grade | null {
  return decisions.reduce<Grade | null>((worst, { grade }) => (worst && ORDER.indexOf(worst) >= ORDER.indexOf(grade) ? worst : grade), null);
}

const isObvious = (d: DecisionSummary): boolean => d.trivial && (d.grade === 'best' || d.grade === 'good');

/** Nothing to learn from: no decision at all, or only obvious ones played well. About a third of all hands. */
export const isQuiet = ({ decisions }: HandSummary): boolean => decisions.every(isObvious);

/** Costs below this are rounding. */
export const hasCost = (lossBb: number): boolean => lossBb >= 0.05;

/** The higher card first, as players say it. */
export const highFirst = (hole: HandSummary['hole']): readonly Card[] => [...hole].sort((a, b) => b - a);

export const STREET_NAMES: Readonly<Record<Street, string>> = { 0: 'Before the flop', 1: 'Flop', 2: 'Turn', 3: 'River' };
const WHERE: Readonly<Record<Street, string>> = { 0: 'before the flop', 1: 'on the flop', 2: 'on the turn', 3: 'on the river' };

/** "before the flop", "on the turn" */
export const onStreet = (street: Street): string => WHERE[street];

const SEATS: Readonly<Record<Position, string>> = {
  BTN: 'Button',
  SB: 'Small blind',
  BB: 'Big blind',
  UTG: 'Under the gun',
  '+1': 'Early position',
  LJ: 'Lojack',
  HJ: 'Hijack',
  CO: 'Cutoff',
};
export const seatName = (position: Position): string => SEATS[position];

const lastStreet = (board: readonly Card[]): Street => (board.length === 0 ? 0 : board.length === 3 ? 1 : board.length === 4 ? 2 : 3);

/** "Folded on the turn", "Won at showdown" */
export function ending({ decisions, flags, board, net }: HandSummary): string {
  const last = decisions.at(-1);
  if (last?.did === 'fold') return `Folded ${onStreet(last.street)}`;
  if (flags.wentToShowdown) return net === 0 ? 'Split at showdown' : flags.wonShowdown ? 'Won at showdown' : 'Lost at showdown';
  return decisions.length === 0 ? 'Everyone folded' : `Won ${onStreet(lastStreet(board))}`;
}

/** For hands without anything to learn: "Easy fold". */
export function quietName({ decisions, flags }: HandSummary): string {
  const last = decisions.at(-1);
  if (!last) return flags.wentToShowdown ? 'No decision' : 'Everyone folded';
  return { fold: 'Easy fold', passive: 'Easy call', aggressive: 'Easy raise' }[last.did];
}
