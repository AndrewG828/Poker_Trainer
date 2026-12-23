/** Which hands show a leak, and where. The coach knows which decisions are behind a leak, here they are found in the hands. */
import { SHOWS } from '@/coach/leaks';
import type { HandSummary } from '@/coach/types';

export const isLeak = (id: string): boolean => SHOWS.has(id);

/** Index of the decision that shows this leak best, or -1. A practice hand shows none: it is for trying things out. */
export function leakDecision(id: string, hand: HandSummary): number {
  const shows = SHOWS.get(id);
  if (!shows || hand.practice) return -1;
  const clearness = hand.decisions.map((d) => shows(d, hand));
  const most = Math.max(0, ...clearness);
  return most > 0 ? clearness.indexOf(most) : -1;
}
