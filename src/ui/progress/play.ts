/** How well the player plays, from what each hand gave up against balanced play. */
import type { Grade, HandSummary } from '@/coach/types';
import { formatMix } from '@/poker/percents';
import { GRADE_ORDER } from '@/ui/charts';

/** From here on a rate per 100 hands says something. */
export const ENOUGH_HANDS = 50;
/** Two halves of that size can be compared, and a mistake has had the time to come back. */
export const MANY_HANDS = 2 * ENOUGH_HANDS;
/** The same for the share of good decisions. */
export const ENOUGH_DECISIONS = 20;

const sum = <T>(items: readonly T[], read: (item: T) => number): number => items.reduce((total, item) => total + read(item), 0);

export const lossPer100 = (hands: readonly HandSummary[]): number => (100 * sum(hands, (hand) => hand.lossBb)) / hands.length;

/** What folding every single hand would give up per 100, which is what the blinds cost. The scale for the number above. */
export const foldingPer100 = (hands: readonly HandSummary[]): number => (100 * sum(hands, (hand) => 1.5 / hand.players)) / hands.length;

/* ---- is it getting better? ---- */

export type Trend = 'better' | 'maybe-better' | 'same' | 'maybe-worse' | 'worse';

export interface Change {
  readonly trend: Trend;
  /** Given up per 100 hands. */
  readonly now: number;
  readonly before: number;
  /** The hands that `before` was taken from. */
  readonly hands: number;
  /** True when the shown hands were split in two, because there are too few before them. */
  readonly isSplit: boolean;
}

function spread(hands: readonly HandSummary[]): number {
  const mean = lossPer100(hands) / 100;
  return sum(hands, (hand) => (hand.lossBb - mean) ** 2) / (hands.length - 1) / hands.length;
}

/** The newest `shown` hands against as many before them. Null when there is nothing to compare with. */
export function changeOf(all: readonly HandSummary[], shown: number): Change | null {
  const from = all.length - shown;
  let now = all.slice(from);
  let before = all.slice(Math.max(0, from - shown), from);
  const isSplit = before.length < Math.max(ENOUGH_HANDS, shown / 2);
  if (isSplit) {
    const middle = Math.floor(shown / 2);
    [before, now] = [now.slice(0, middle), now.slice(middle)];
  }
  if (before.length < ENOUGH_HANDS || now.length < ENOUGH_HANDS) return null;
  const [a, b] = [lossPer100(now), lossPer100(before)];
  const noise = 100 * Math.sqrt(spread(now) + spread(before));
  // In units of what chance alone does. 1.96 is the usual bar for "not a coincidence".
  const z = noise > 0 ? (a - b) / noise : 0;
  const size = Math.abs(z) >= 1.96 ? '' : 'maybe-';
  const trend: Trend = Math.abs(z) < 1 ? 'same' : `${size}${z < 0 ? 'better' : 'worse'}`;
  return { trend, now: a, before: b, hands: before.length, isSplit };
}

/* ---- the curve ---- */

export interface Curve {
  /** Hands behind each point. */
  readonly window: number;
  readonly values: readonly number[];
  /** When the last hand of each point was played. */
  readonly times: readonly number[];
}

/** More points than a phone has pixels help nobody. */
const MOST_POINTS = 400;

/** Every n-th place of a list, always with the last one. */
export function places(length: number): readonly number[] {
  const step = Math.max(1, Math.ceil(length / MOST_POINTS));
  return Array.from({ length: Math.ceil(length / step) }, (_, i) => length - 1 - i * step).reverse();
}

const windowFor = (shown: number): number => (shown <= 100 ? ENOUGH_HANDS : Math.min(1000, Math.max(100, Math.round(shown / 250) * 50)));

/** What was given up per 100 hands, averaged over the hands up to each point. The hands before the shown ones help the first points along. */
export function curveOf(all: readonly HandSummary[], shown: number): Curve | null {
  const window = windowFor(shown);
  const first = Math.max(all.length - shown, window - 1);
  if (all.length - first < 10) return null;
  const until = [0]; // what all hands before each one gave up
  for (const hand of all) until.push(until[until.length - 1] + hand.lossBb);
  const picked = places(all.length - first).map((place) => first + place);
  return {
    window,
    values: picked.map((i) => (100 * (until[i + 1] - until[i + 1 - window])) / window),
    times: picked.map((i) => all[i].time),
  };
}

/* ---- what costs the most ---- */

export interface Costliest {
  readonly grade: Grade;
  /** Of all decisions that were not obvious: "4%", as in the list of all grades, which add up to 100. */
  readonly decisions: string;
  /** Of everything that was given up, 0..1. */
  readonly loss: number;
}

/** The grade that explains most of what was given up. */
export function costliestGrade(hands: readonly HandSummary[]): Costliest | null {
  const real = hands.flatMap((hand) => hand.decisions).filter((decision) => !decision.trivial);
  const total = sum(real, (decision) => decision.lossBb);
  if (total < 0.05) return null;
  const graded = (wanted: Grade) => real.filter(({ grade }) => grade === wanted);
  const percents = formatMix(GRADE_ORDER.map((grade) => graded(grade).length));
  const parts = (['inaccuracy', 'mistake', 'blunder'] as const).map((grade): Costliest => ({
    grade,
    decisions: percents[GRADE_ORDER.indexOf(grade)],
    loss: sum(graded(grade), ({ lossBb }) => lossBb) / total,
  }));
  const most = parts.reduce((a, b) => (b.loss > a.loss ? b : a));
  return most.loss > 0 ? most : null;
}
