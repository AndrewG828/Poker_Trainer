/** Small readers over `DecisionFacts` that the grader, the price bar and the texts share. */
import type { DecisionFacts, OptionFacts, Tier, VillainFacts } from '@/brain/types';
import { classOf } from '@/poker/cards';
import type { ActionKind, Cents } from '@/poker/types';
import type { ActionClass } from './types';

/** Below this frequency balanced play does not really use an option. */
export const LIVE = 0.035;

/** A hand that balanced play brings here less often than this is out of place. */
const IN_RANGE = 0.05;

/**
 * Does balanced play ever hold this hand here? If not, the solver never had to
 * learn what to do with it: what the options are worth is still right, how often
 * they are chosen means nothing.
 */
export const isInRange = ({ hole, rangeGrid }: DecisionFacts): boolean =>
  rangeGrid[classOf(hole[0], hole[1])] >= IN_RANGE;

function classOfAction(kind: ActionKind): ActionClass {
  if (kind === 'fold') return 'fold';
  return kind === 'check' || kind === 'call' ? 'passive' : 'aggressive';
}

export const optionClass = (o: OptionFacts): ActionClass => classOfAction(o.action.kind);

const CHART_ORDER = { aggressive: 0, passive: 1, fold: 2 } as const;

/** The order in which every chart draws actions from left to right: the largest bet first, the fold last. */
export const byAggression = (a: OptionFacts, b: OptionFacts): number =>
  CHART_ORDER[optionClass(a)] - CHART_ORDER[optionClass(b)] || b.action.to - a.action.to;

export type Shares = Readonly<Record<ActionClass, number>>;

function sumByClass(options: readonly OptionFacts[], read: (o: OptionFacts) => number): Shares {
  const sum = { fold: 0, passive: 0, aggressive: 0 };
  for (const o of options) sum[optionClass(o)] += read(o);
  return sum;
}

/** How often balanced play folds, checks or calls, and bets or raises this exact hand. */
export const handShares = (options: readonly OptionFacts[]): Shares => sumByClass(options, (o) => o.freq);

/** The same over the hero's whole range. */
export const rangeShares = (options: readonly OptionFacts[]): Shares => sumByClass(options, (o) => o.rangeFreq);

/** The options balanced play really uses. Never empty as long as there are options. */
export function played(options: readonly OptionFacts[]): readonly OptionFacts[] {
  const live = options.filter((o) => o.freq >= LIVE);
  if (live.length > 0) return live;
  const top = Math.max(...options.map((o) => o.freq));
  return options.filter((o) => o.freq === top);
}

/** Highest expected value; the more frequent option wins a tie. */
export function highestEv(options: readonly OptionFacts[]): OptionFacts | undefined {
  let best: OptionFacts | undefined;
  for (const o of options) {
    if (!best || o.ev > best.ev || (o.ev === best.ev && o.freq > best.freq)) best = o;
  }
  return best;
}

export const ofClass = (options: readonly OptionFacts[], cls: ActionClass): readonly OptionFacts[] =>
  options.filter((o) => optionClass(o) === cls);

export const findKind = (facts: DecisionFacts, kind: ActionKind): OptionFacts | undefined =>
  facts.options.find((o) => o.action.kind === kind);

/** Calling ends the betting: somebody is all-in and no raise is possible. */
export function callEndsBetting(facts: DecisionFacts): boolean {
  const call = findKind(facts, 'call');
  return call !== undefined && !findKind(facts, 'raise') && (call.allIn || facts.effective <= facts.toCall);
}

/** What the hero did, or undefined for a live hint. */
export const chosenOption = (facts: DecisionFacts): OptionFacts | undefined => facts.options[facts.chosen];

/** Chips the hero already has in front on this street. */
export function inFront(facts: DecisionFacts): Cents {
  const stays = findKind(facts, 'fold') ?? findKind(facts, 'check');
  if (stays) return stays.action.to;
  const call = findKind(facts, 'call');
  if (call) return call.action.to - facts.toCall;
  return facts.street === 0 ? facts.invested : 0;
}

/** Chips an option takes out of the hero's stack. */
export const addedBy = (facts: DecisionFacts, o: OptionFacts): Cents => o.action.to - inFront(facts);

/** Nothing can follow a call but the showdown against one opponent. */
const callIsShownDown = (facts: DecisionFacts): boolean =>
  facts.opponents === 1 && facts.behind === 0 && facts.toCall > 0 && (facts.street === 3 || callEndsBetting(facts));

/**
 * The facts with calls worth what they must be worth. One that is shown down
 * follows from price and win chance alone; a chart only knows it for round
 * stacks. No other call loses more than it takes, because the hand can still be
 * folded afterwards, which solutions forget with hands that never get there.
 */
export function withSoundCalls(facts: DecisionFacts): DecisionFacts {
  const plain = callIsShownDown(facts) ? Math.round(facts.equity * (facts.pot + facts.toCall)) - facts.toCall : null;
  const worth = (o: OptionFacts): number => (o.action.kind === 'call' ? (plain ?? Math.max(o.ev, -addedBy(facts, o))) : o.ev);
  if (facts.options.every((o) => worth(o) === o.ev)) return facts;
  return { ...facts, options: facts.options.map((o) => ({ ...o, ev: worth(o) })) };
}

/** The opponent the hand is mainly played against: the one who bet, or the only one left. */
export function mainVillain(facts: DecisionFacts): VillainFacts | null {
  const bettor = facts.villains.find((v) => v.seat === facts.bettor);
  if (bettor) return bettor;
  return facts.villains.length === 1 ? (facts.villains[0] ?? null) : null;
}

/**
 * How far the numbers can be trusted. Preflop charts carry the mark of a
 * multiway spot, because they rest on a model of the later streets, but their
 * error is small and already part of `noise`.
 */
export const trust = ({ street, tier }: DecisionFacts): Tier => (street === 0 && tier === 'multiway' ? 'solver' : tier);

/** How often everybody folds to a first raise is the weakest point of an estimate, so nobody gets to see it. */
export const foldsAreKnown = (facts: DecisionFacts): boolean => facts.spot !== 'open' || trust(facts) !== 'estimate';

export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
