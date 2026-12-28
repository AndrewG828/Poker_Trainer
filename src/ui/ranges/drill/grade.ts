/** Judges an answer of the drill by the chart, with the measures of the coach. */
import { CLEARLY_AHEAD_BB, IN_MIX } from '@/coach/grade';
import { regularActions, toleranceAt, usualAction } from '../hands';
import { lastOf, type Trail } from '../line';

/** right: what balanced play does most. fine: a regular part of the mix, or worth the same. wrong: it costs something. */
export type Mark = 'right' | 'fine' | 'wrong';

export interface Verdict {
  readonly mark: Mark;
  /** Big blinds given up on average. 0 unless it was wrong. */
  readonly cost: number;
  /** What balanced play does instead, or the answer itself when that is a part of it. */
  readonly best: number;
}

/** Share from which on an action is one of the main plays, whatever else there is. */
const MAIN = 0.4;
/** Shares that differ by less are the same. */
const EVEN = 0.05;

/** `choice` is an index into the actions of the chart at the end of the trail. */
export function judge(trail: Trail, hand: number, choice: number): Verdict {
  const node = lastOf(trail);
  const share = node.freq[choice][hand];
  const value = node.ev[choice][hand];
  const usual = usualAction(node, hand);
  if (share >= MAIN || share >= node.freq[usual][hand] - EVEN) return { mark: 'right', cost: 0, best: choice };
  if (share >= IN_MIX) return { mark: 'fine', cost: 0, best: choice };

  // The best of what balanced play really does here. The value of a play that never happens is only a guess.
  const top = regularActions(node, hand).reduce((a, b) => (node.ev[b][hand] > node.ev[a][hand] ? b : a), usual);
  const best = node.ev[top][hand] - node.ev[usual][hand] < CLEARLY_AHEAD_BB ? usual : top;
  const cost = node.ev[best][hand] - value;
  return cost <= toleranceAt(trail, top, choice) ? { mark: 'fine', cost: 0, best } : { mark: 'wrong', cost, best };
}
