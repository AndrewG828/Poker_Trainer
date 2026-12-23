/** The curve on the bankroll graph: one point for every hand that changed what the player is worth. */
import type { Cents } from '@/poker/types';
import type { BalancePoint } from './types';
import { isCount, isInteger, isTime } from './validate';

export interface WorthPoint extends BalancePoint {
  /** Counts the changes from 0. Points that are thinned out leave gaps, so it still tells how many hands lie between two points. */
  readonly n: number;
}

export const MOST_POINTS = 2000;
const STRETCHES = 500;

/** The last point of an earlier day: what today's change is measured from. */
function startOfToday<P extends BalancePoint>(points: readonly P[], now: number): P {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  return points.findLast((point) => point.time < midnight) ?? points[0];
}

/** Won or lost since midnight. */
export function todayChange(points: readonly BalancePoint[], now: number = Date.now()): Cents {
  return points.length === 0 ? 0 : points[points.length - 1].worth - startOfToday(points, now).worth;
}

/** Returns the same list when nothing changed. */
export function addPoint(points: readonly WorthPoint[], { worth, time }: BalancePoint): readonly WorthPoint[] {
  const last = points.at(-1);
  if (!last) return [{ time, worth, n: 0 }];
  if (last.worth === worth) return points;
  // After the clock was set back, points from the "future" would bend the curve for good.
  const past = last.time > time ? points.map((point) => (point.time > time ? { ...point, time } : point)) : points;
  const next = [...past, { time, worth, n: last.n + 1 }];
  return next.length > MOST_POINTS ? thin(next, startOfToday(next, time)) : next;
}

/**
 * Divides the hands into equal stretches and keeps the lowest and the highest
 * point of each. All periods lose detail alike, however often this runs, and the
 * outline stays: the best and the worst moment are always exact.
 */
export function thin(points: readonly WorthPoint[], keep: WorthPoint): readonly WorthPoint[] {
  const first = points[0];
  const last = points[points.length - 1];
  const length = (last.n - first.n + 1) / STRETCHES;
  const low = new Map<number, WorthPoint>();
  const high = new Map<number, WorthPoint>();
  for (const point of points) {
    const stretch = Math.floor((point.n - first.n) / length);
    if (!low.has(stretch) || point.worth < low.get(stretch)!.worth) low.set(stretch, point);
    if (!high.has(stretch) || point.worth > high.get(stretch)!.worth) high.set(stretch, point);
  }
  const kept = new Set([first, last, keep, ...low.values(), ...high.values()]);
  return points.filter((point) => kept.has(point));
}

/* ---- storage format: three plain numbers per point ---- */

export const encodePoints = (points: readonly WorthPoint[]) => points.map(({ time, worth, n }) => [time, worth, n]);

export function decodePoints(data: unknown): readonly WorthPoint[] | null {
  if (!Array.isArray(data)) return null;
  const points: WorthPoint[] = [];
  for (const entry of data) {
    if (!Array.isArray(entry)) continue;
    const [time, worth, n] = entry as unknown[];
    const usable = isTime(time) && isInteger(worth) && isCount(n) && n > (points.at(-1)?.n ?? -1);
    if (usable) points.push({ time, worth, n });
  }
  return points.length > 0 ? points : null;
}
