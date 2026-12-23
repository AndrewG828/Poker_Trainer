/** The few numbers that are kept about every hand for ever. */
import { positionOf } from '@/poker/rules';
import type { HandState } from '@/poker/types';
import { chosenOption, handShares, isInRange, optionClass, type Shares } from './facts';
import { flagsOf } from './line';
import type { DecisionSummary, HandReview, HandSummary, ReviewedDecision } from './types';

const HERO = 0;

/** Enough for statistics, and much shorter in storage. */
const short = (x: number): number => Math.round(x * 1000) / 1000;

/** What balanced play does. A hand it never brings here has no strategy, so there the best option counts. */
function balancedPlay({ facts, verdict }: ReviewedDecision): Shares {
  const best = facts.options[verdict.best];
  if (!isInRange(facts) && best) {
    return { fold: 0, passive: 0, aggressive: 0, [optionClass(best)]: 1 };
  }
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
      gto: balancedPlay(decision),
      grade: verdict.grade,
      lossBb: short(verdict.lossBb),
      trivial: verdict.trivial,
      templateId: text.id,
    },
  ];
}

export interface SummaryOptions {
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
  };
}
