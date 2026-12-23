/** When the coach speaks up without being asked. */
import type { HandReview, ReviewedDecision } from '@/coach/types';
import type { Settings } from '@/store/types';

/** The review after a hand: for anything that cost something, or for every hand with a real decision. */
export function opensItself({ decisions }: HandReview, when: Settings['autoReview']): boolean {
  if (when === 'off') return false;
  return decisions.some(({ verdict }) => (when === 'mistakes' ? !verdict.free : !verdict.trivial));
}

/** The small verdict during the hand. It is about the last decision only, `count` being how many there were. */
export function liveVerdict(live: readonly ReviewedDecision[], count: number, when: Settings['livePill']): ReviewedDecision | null {
  const last = live.at(-1);
  if (when === 'off' || last?.facts.index !== count - 1) return null;
  return when === 'every' || !last.verdict.free ? last : null;
}
