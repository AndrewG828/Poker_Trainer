/** The few numbers that are kept about every hand for ever. */
import { positionOf } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { chosenOption, handShares, isInRange, optionClass, played, type Shares } from './facts';
import { betterAgainstThem } from './grade';
import { flagsOf } from './line';
import type { ActionClass, DecisionSummary, HandReview, HandSummary, ReviewedDecision } from './types';

const HERO = 0;

/** Enough for statistics, and much shorter in storage. */
const short = (x: number): number => Math.round(x * 1000) / 1000;

const only = (kind: ActionClass): Shares => ({ fold: 0, passive: 0, aggressive: 0, [kind]: 1 });

/** Against the players who are really there, a play that belongs to balanced play is clearly not the best one. */
const isUpToTheRead = ({ facts }: ReviewedDecision): boolean =>
  played(facts.options).some((o) => betterAgainstThem(facts, facts.options.indexOf(o)) !== undefined);

/**
 * What the hero's play is measured by: what balanced play does. Whoever adapts to
 * players with a style of their own leaves it on purpose, though, and whoever
 * does not makes no mistake either. Neither says anything about habits, so there
 * the play itself is the measure.
 */
function yardstick(decision: ReviewedDecision, did: ActionClass): Shares {
  const { facts, verdict } = decision;
  if (verdict.free && (verdict.read || isUpToTheRead(decision))) return only(did);
  const best = facts.options[verdict.best];
  // A hand that balanced play never brings here has no strategy, so there the best option counts.
  if (!isInRange(facts) && best) return only(optionClass(best));
  const { fold, passive, aggressive } = handShares(facts.options);
  return { fold: short(fold), passive: short(passive), aggressive: short(aggressive) };
}

function summarizeDecision(decision: ReviewedDecision): DecisionSummary[] {
  const { facts, verdict, text } = decision;
  const chosen = chosenOption(facts);
  if (!chosen || facts.tier === 'none') return [];
  return [
    {
      street: facts.street,
      spot: facts.spot,
      position: facts.position,
      inPosition: facts.inPosition,
      initiative: facts.initiative,
      betFaced: short(facts.betFaced),
      did: optionClass(chosen),
      gto: yardstick(decision, optionClass(chosen)),
      grade: verdict.grade,
      lossBb: short(verdict.lossBb),
      trivial: verdict.trivial,
      templateId: text.id,
    },
  ];
}

interface SummaryOptions {
  /** When the hand was played, Unix time in ms. */
  readonly time: number;
  /** Played on from an earlier decision: kept out of money and statistics. */
  readonly practice: boolean;
}

export function summarize(state: HandState, review: HandReview, { time, practice }: SummaryOptions): HandSummary {
  const { config, board } = state;
  return {
    id: config.id,
    time,
    players: config.seats.length,
    position: positionOf(config, HERO),
    bb: config.bb,
    net: review.net,
    expectedNet: review.net - (review.allInLuck ?? 0),
    lossBb: short(review.lossBb),
    hole: config.seats[HERO].hole,
    board,
    decisions: review.decisions.flatMap(summarizeDecision),
    flags: flagsOf(state, HERO),
    practice,
    reviewed: true,
  };
}
