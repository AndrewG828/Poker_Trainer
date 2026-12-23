/** Which chips lie on the table for an amount: a few discs that show at a glance how much it is. */
import type { Cents } from '@/poker/types';

/** Values in big blinds, the largest first. The names are the colours, as on a casino table. */
const VALUES = [
  ['orange', 1000],
  ['blue', 500],
  ['plum', 100],
  ['black', 25],
  ['green', 5],
  ['red', 1],
  ['ivory', 0.5],
] as const;

type ChipColor = (typeof VALUES)[number][0];

/** More discs than this cannot be told apart at the size of a bet. */
export const MOST_DISCS = 5;

/** Of a disc, as a share of its width. */
export const THICKNESS = 0.171;

/** Amounts are divided by the big blind, which leaves crumbs behind. */
const CRUMB = 1e-6;

/** From the bottom of the stack to the top, the most valuable chips first. What does not fit is left out: the amount is printed beside it. */
export function chipsFor(amount: Cents, bb: Cents): readonly ChipColor[] {
  const discs: ChipColor[] = [];
  let left = amount / bb;
  for (const [color, value] of VALUES) {
    const count = Math.floor(left / value + CRUMB);
    for (let i = 0; i < count && discs.length < MOST_DISCS; i++) discs.push(color);
    left -= count * value;
  }
  // A few cents are still a chip.
  return discs.length > 0 || amount <= 0 ? discs : ['ivory'];
}
