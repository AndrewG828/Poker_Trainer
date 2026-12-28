/** Puts verdicts, words, prices and the result of a hand together. */
import type { DecisionFacts, HandFacts } from '@/brain/types';
import { HERO } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { explain } from './explain';
import { verdict } from './grade';
import { lessonOf, missedBy, outcome } from './outcome';
import { priceBar } from './price';
import { readNote } from './readNote';
import type { HandReview, Level, ReviewedDecision } from './types';
import type { Units } from './words';

/** One decision with its verdict, its words and its price bar. */
export function reviewDecision(facts: DecisionFacts, level: Level, units: Units = 'bb'): ReviewedDecision {
  const v = verdict(facts, level);
  return { facts, verdict: v, text: explain(facts, v, level, units), price: priceBar(facts), reads: readNote(facts, v, level, units) };
}

/**
 * How much a fine decision has to teach: rare finds, good reads and what these
 * players would have paid for first, then close ones, then the big pots.
 */
function interest(decision: ReviewedDecision): number {
  const { facts, verdict, text } = decision;
  const { best } = verdict;
  const gain = Math.min(missedBy(decision), 5);
  const potBb = facts.pot / facts.bb;
  const top = facts.options[best]?.ev ?? 0;
  const runnerUp = Math.max(...facts.options.filter((_, i) => i !== best).map((o) => o.ev));
  const isClose = top - runnerUp <= 0.05 * facts.pot;
  const rare = text.id === 'GREAT_FIND' ? 1000 : verdict.read ? 800 : 0;
  return rare + (gain > 0 ? 300 + 200 * gain : 0) + (isClose ? 200 : 0) + Math.min(potBb, 100) + 10 * facts.street;
}

/** The decision to open first: the one that the hand is about, or in one without errors the most instructive that was not obvious. */
function focusOf(decisions: readonly ReviewedDecision[]): number {
  const lesson = lessonOf(decisions);
  if (lesson) return decisions.indexOf(lesson);
  const worthALook = decisions.filter((d) => !d.verdict.trivial || missedBy(d) > 0);
  const interests = worthALook.map(interest);
  return decisions.indexOf(worthALook[interests.indexOf(Math.max(...interests))]);
}

export function reviewHand(state: HandState, facts: HandFacts, level: Level, units: Units = 'bb'): HandReview {
  const decisions = facts.decisions.map((d) => reviewDecision(d, level, units));
  const net = state.result?.net[HERO] ?? 0;
  return {
    handId: facts.handId,
    decisions,
    focus: focusOf(decisions),
    lossBb: decisions.reduce((sum, d) => sum + d.verdict.lossBb, 0),
    net,
    outcome: outcome(state, decisions, facts, units),
    luck: facts.luck,
    allInLuck: facts.allInEv && net - facts.allInEv.net,
  };
}
