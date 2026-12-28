import type { HandFacts } from '@/brain/types';
import { explain } from '@/coach/explain';
import { outcome } from '@/coach/outcome';
import { readNote } from '@/coach/readNote';
import type { HandReview, Level } from '@/coach/types';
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

export function reworded(hand: HandState, review: HandReview, level: Level, units: Units): HandReview {
  const decisions = review.decisions.map((decision) => {
    const { facts, verdict } = decision;
    return { ...decision, text: explain(facts, verdict, level, units), reads: readNote(facts, verdict, level, units) };
  });
  const facts = { handId: review.handId, decisions: decisions.map((decision) => decision.facts), luck: review.luck, allInEv: allInOf(hand, review) };
  return { ...review, decisions, outcome: outcome(hand, decisions, facts, units) };
}
