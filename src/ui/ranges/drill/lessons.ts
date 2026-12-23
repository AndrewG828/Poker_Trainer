/** Which hands teach something. */
import type { ChartNode } from '@/brain/types';
import { classCells } from '@/poker/cards';
import { isSound, regularActions, SELDOM, usualAction } from '../hands';
import { lastOf, potAfter, type Trail } from '../line';

/** True when a hand has only one regular play. */
const isPure = (node: ChartNode, hand: number): boolean => regularActions(node, hand).length < 2;

/** For every hand the cells that touch its own in the grid. */
const NEIGHBOURS: readonly (readonly number[])[] = classCells.map(({ index, row, col }) =>
  classCells.filter((cell) => cell.index !== index && Math.abs(cell.row - row) <= 1 && Math.abs(cell.col - col) <= 1).map((cell) => cell.index),
);

/** A hand on which nobody needs to think: it always does the same, and so does everything around it. */
export function isObvious(node: ChartNode, hand: number): boolean {
  if (!isPure(node, hand)) return false;
  const usual = usualAction(node, hand);
  return NEIGHBOURS[hand].every((other) => node.reach[other] < SELDOM || (isPure(node, other) && usualAction(node, other) === usual));
}

const OBVIOUS = 0.03;
const BORDER = 0.6;
const MIXED = 1;
/** Hands to fold are made at most this much rarer. Beyond it only aces and kings would come up more often in a tight chart. */
const RAREST = 0.12;

/**
 * How often to ask for each hand at the end of a trail, 0 for those that cannot be
 * here. Hands that are mixed or lie next to a border teach the most. A few obvious
 * ones stay in, so that nobody can tell that it must be close because it was asked.
 */
export function lessonsOf(trail: Trail): readonly number[] {
  const node = lastOf(trail);
  const potBb = potAfter(trail);
  const isFolded = (hand: number) => node.actions[usualAction(node, hand)].kind === 'fold';
  const weights = classCells.map(({ index: hand, combos }) => {
    const reach = node.reach[hand];
    if (!(reach >= SELDOM) || !isSound(node, hand, potBb)) return 0;
    const interest = isObvious(node, hand) ? OBVIOUS : isPure(node, hand) ? BORDER : MIXED;
    // Roots, or three out of four hands would be offsuit and what is rare here would never come up.
    return interest * Math.sqrt(reach * combos);
  });

  // Most hands are folded, so whoever always folds would do well. Here that is right about every other time.
  const total = (isFold: boolean) => weights.reduce((sum, weight, hand) => (isFolded(hand) === isFold ? sum + weight : sum), 0);
  const rarer = Math.min(1, Math.max(RAREST, total(false) / Math.max(total(true), 1e-9)));
  return weights.map((weight, hand) => (isFolded(hand) ? weight * rarer : weight));
}
