/** Choosing a bet size: where it starts and how it moves. */
import { actsBeforeRaiser } from '@/poker/rules';
import { potFraction, snapAmount, type BetFacts, type Preset } from '@/poker/sizing';
import type { Cents, HandState } from '@/poker/types';

const USUAL: readonly Preset['label'][] = ['2.5x', '3x', '75%'];
const USUAL_WHEN_MORE_IS_NEEDED: readonly Preset['label'][] = ['4x', ...USUAL];
const DEEP_IN_RAISES = { duel: 19, table: 13 } as const;

function hasCaller({ events }: HandState): boolean {
  const kinds = events.flatMap((e) => (e.t === 'action' ? [e.action.kind] : []));
  return kinds.lastIndexOf('call') > kinds.lastIndexOf('raise');
}

function needsMore(state: HandState, most: Cents): boolean {
  const isDeep = most >= DEEP_IN_RAISES[state.players.length === 2 ? 'duel' : 'table'] * state.currentBet;
  return isDeep && (actsBeforeRaiser(state) || hasCaller(state));
}

/** The size every decision of a kind starts with. Always the same one, so that it never says anything about the hand. */
export function usualSize(options: readonly Preset[], state: HandState): Cents | null {
  const opening = options.filter(({ kind }) => kind === 'bb')[1];
  const wanted = needsMore(state, options.at(-1)?.to ?? 0) ? USUAL_WHEN_MORE_IS_NEEDED : USUAL;
  const usual = opening ?? wanted.flatMap((name) => options.filter(({ label }) => label === name))[0];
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
