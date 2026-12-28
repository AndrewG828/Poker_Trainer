import type { HandFacts } from '@/brain/types';
import { explain } from '@/coach/explain';
import { verdict } from '@/coach/grade';
import { outcome } from '@/coach/outcome';
import { readNote } from '@/coach/readNote';
import { reviewHand } from '@/coach/review';
import type { HandReview, Level, Verdict } from '@/coach/types';
import type { Units } from '@/coach/words';
import { HERO } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { viewAt } from '@/poker/view';

function allInOf({ config, events, players, result }: HandState, { net, allInLuck }: HandReview): HandFacts['allInEv'] {
  if (!result || allInLuck === null) return null;
  const worth = net - allInLuck;
  const pots = result.pots.reduce((sum, { amount, eligible }) => (eligible.includes(HERO) ? sum + amount : sum), 0);
  const { street } = viewAt(config, events, events.findIndex((e) => e.t === 'reveal'));
  return { street, equity: (worth + players[HERO].total) / pots, net: worth };
}

const factsOf = (hand: HandState, review: HandReview): HandFacts => ({
  handId: review.handId,
  decisions: review.decisions.map(({ facts }) => facts),
  luck: review.luck,
  allInEv: allInOf(hand, review),
});

export function reworded(hand: HandState, review: HandReview, level: Level, units: Units): HandReview {
  const decisions = review.decisions.map((decision) => {
    const { facts, verdict: given } = decision;
    return { ...decision, text: explain(facts, given, level, units), reads: readNote(facts, given, level, units) };
  });
  return { ...review, decisions, outcome: outcome(hand, decisions, factsOf(hand, review), units) };
}

const LEVELS: readonly Level[] = ['beginner', 'standard', 'expert'];
/** Big blinds. What storage rounds away can move a loss by this much. */
const ROUNDING = 0.01;

const isSameVerdict = (a: Verdict, b: Verdict): boolean =>
  a.grade === b.grade && a.best === b.best && a.free === b.free && a.read === b.read && a.unsure === b.unsure && Math.abs(a.lossBb - b.lossBb) < ROUNDING;

/** False for the verdicts of an older version. Nobody has stored the level they were given at. */
export const isJudgedAsToday = ({ decisions }: HandReview): boolean =>
  LEVELS.some((level) => decisions.every(({ facts, verdict: given }) => isSameVerdict(given, verdict(facts, level))));

export const rejudged = (hand: HandState, review: HandReview, level: Level, units: Units): HandReview => reviewHand(hand, factsOf(hand, review), level, units);
