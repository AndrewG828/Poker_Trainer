/** Choosing a bet size: where it starts and how it moves. */
import { potFraction, snapAmount, type BetFacts, type Preset } from '@/poker/sizing';
import type { Cents } from '@/poker/types';

/** The size every decision of a kind starts with. Always the same one, so that it never says anything about the hand. */
const USUAL: readonly Preset['label'][] = ['3x', '2.5x', '75%'];

export function usualSize(options: readonly Preset[]): Cents | null {
  const opening = options.filter(({ kind }) => kind === 'bb')[1];
  const usual = opening ?? options.find(({ label }) => USUAL.includes(label));
  // With a short stack the usual size may not exist: then the largest that is not everything.
  return (usual ?? options.findLast(({ kind }) => kind !== 'all-in') ?? options[0])?.to ?? null;
}

const SMALL_STEP = 0.5;
const BIG_STEP = 5;

/** One step up or down, in half or in five big blinds. It lands on round sizes: 18.4 becomes 19, then 19.5. */
export function stepSize(facts: BetFacts, to: Cents, direction: 1 | -1, big: boolean, bb: Cents): Cents {
  const grid = SMALL_STEP * bb;
  const wanted = to + direction * (big ? BIG_STEP : SMALL_STEP) * bb;
  return snapAmount(facts, Math.round(wanted / grid) * grid);
}

/** The most that can be bet. It may be the opponent who is all-in with it. */
export const isAllIn = ({ max }: BetFacts, to: Cents): boolean => to >= max;

/** Worth a second question: everything, or more than twice the pot. */
export const isBig = (facts: BetFacts, to: Cents): boolean => isAllIn(facts, to) || potFraction(facts, to) > 2;
