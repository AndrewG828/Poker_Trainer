/**
 * Everything a text may say about one decision, worked out once from the facts.
 * Templates only combine these figures, they never calculate on their own.
 */
import type { DecisionFacts, OptionFacts, VillainFacts } from '@/brain/types';
import { holding, type Holding } from '@/poker/evaluator';
import type { Position } from '@/poker/types';
import {
  addedBy,
  chosenOption,
  clamp01,
  handShares,
  highestEv,
  inFront,
  mainVillain,
  ofClass,
  optionClass,
  played,
  rangeShares,
  type Shares,
  withSoundCalls,
} from './facts';
import { chanceSpan } from './doubt';
import { balancedTolerance, betterAgainstThem, certainGap } from './grade';
import { candidateBet, foldMaths, needed, playsLike, quietEv, type FoldMaths } from './price';
import type { ActionClass, Level, Verdict } from './types';
import type { Units } from './words';

/** `advise` is for a live hint: there is nothing to praise or correct yet. */
export type Mode = 'praise' | 'correct' | 'advise';

export interface Spot {
  readonly facts: DecisionFacts;
  readonly verdict: Verdict;
  readonly level: Level;
  /** What amounts are told in. */
  readonly units: Units;
  readonly mode: Mode;
  /** Fine in balanced play, but another play earns clearly more against the players who are really there. */
  readonly outdone: boolean;
  /** Nothing to think about, whoever the others are. */
  readonly obvious: boolean;

  /** What the hero did. For a hint: what balanced play would do. */
  readonly me: OptionFacts;
  /** The option to compare with: the best one, or the best size where only the size was wrong. */
  readonly best: OptionFacts;
  readonly did: ActionClass;
  /** The kind of action the text argues for: the hero's own when it was fine. */
  readonly should: ActionClass;
  /** How often balanced play does each, with this hand and with the whole range. */
  readonly hand: Shares;
  readonly range: Shares;

  /** The one opponent the hand is played against, or the one who bet. */
  readonly rival: VillainFacts | null;
  /** Exactly one opponent is left. */
  readonly solo: boolean;
  /**
   * The hero's win chance is measured against the rival alone. Before the flop
   * it leaves out everybody who has not put chips in by choice.
   */
  readonly duel: boolean;

  readonly facing: boolean;
  readonly need: number;
  readonly had: number;
  readonly span: readonly [number, number] | null;
  /** What the hand is worth after calling, as a share of the pot. Same as `had` when there is nothing to call. */
  readonly likes: number;

  /** The bet or raise the text is about: the hero's, else the one that was the alternative. */
  readonly bet: OptionFacts | null;
  readonly answer: OptionFacts['response'];
  /** Null also where the value of the bet does not follow from the folds. */
  readonly folds: FoldMaths | null;
  /** What the hand wins without betting, as a share of the pot. */
  readonly quietShare: number;

  /** Chance to be ahead of everybody right now. */
  readonly ahead: number;
  readonly holding: Holding | null;
  /** Best option of another kind than the hero's. */
  readonly alternative: OptionFacts | null;
  /** In cents: how much more the hero's play is worth than that. */
  readonly gain: number;
  /** In cents: how much less the hero's play is worth than the best one, also when the grade forgives it. */
  readonly behindBest: number;
  /** In cents: differences up to this mean nothing. */
  readonly tolerance: number;
  readonly certainGap: number;
  /** Chips that can still be won after a call. */
  readonly leftAfterCall: number;
}

/** The same win chance, apart from rounding. A second opponent takes away far more than this. */
const SAME = 0.02;

function isDuel(facts: DecisionFacts, rival: VillainFacts | null): boolean {
  if (facts.opponents === 1) return true;
  return facts.street === 0 && rival !== null && Math.abs(rival.beaten - facts.equity) <= SAME;
}

export function readSpot(raw: DecisionFacts, verdict: Verdict, level: Level, units: Units = 'bb'): Spot {
  const facts = withSoundCalls(raw);
  const chosen = chosenOption(facts);
  const rival = mainVillain(facts);
  const top = facts.options[verdict.best];
  const me = chosen ?? top;
  const did = optionClass(me);
  // Where only the size was wrong, the better size is what matters, even if a check would do as well.
  const best = verdict.sizeOnly ? (highestEv(played(ofClass(facts.options, did))) ?? top) : top;
  const should = verdict.free ? did : optionClass(best);
  const need = needed(facts);
  const had = facts.equity;

  const bet = did === 'aggressive' ? me : should === 'aggressive' ? best : (candidateBet(facts) ?? null);
  // Of all bets the one the text is about, or two sentences in a row would speak of different ones.
  const likely = candidateBet(facts) ?? highestEv(ofClass(facts.options, 'aggressive'));
  const others = facts.options.filter((o) => optionClass(o) !== did && (optionClass(o) !== 'aggressive' || o === likely));
  const alternative = highestEv(others) ?? null;
  const compared = me === best ? (alternative ?? me) : best;
  const outdone = betterAgainstThem(raw, facts.options.indexOf(me)) !== undefined;

  return {
    facts,
    verdict,
    level,
    units,
    mode: !chosen ? 'advise' : verdict.free ? 'praise' : 'correct',
    outdone: verdict.free && outdone,
    obvious: verdict.trivial && !outdone,
    me,
    best,
    did,
    should,
    hand: handShares(facts.options),
    range: rangeShares(facts.options),
    rival,
    solo: facts.opponents === 1,
    duel: isDuel(facts, rival),
    facing: facts.toCall > 0,
    need,
    had,
    span: chanceSpan(facts),
    likes: playsLike(facts) ?? had,
    bet,
    answer: bet?.response ?? null,
    folds: bet && foldMaths(facts, bet),
    quietShare: facts.pot > 0 ? quietEv(facts) / facts.pot : 0,
    ahead: facts.villains.reduce((chance, v) => chance * v.beaten, 1),
    holding: facts.board.length >= 3 ? holding(facts.hole, facts.board) : null,
    alternative,
    gain: alternative ? me.ev - alternative.ev : 0,
    behindBest: Math.max(0, best.ev - me.ev),
    tolerance: balancedTolerance(facts, me, compared) * facts.bb,
    certainGap: certainGap(facts, me, compared) * facts.bb,
    leftAfterCall: Math.max(0, facts.effective - facts.toCall),
  };
}

/* ------------------------------------------------------------------ */
/* Prices that follow from sizes alone                                 */
/* ------------------------------------------------------------------ */

/** A bet as a share of the pot before it. */
export const potShare = (facts: DecisionFacts, bet: OptionFacts): number => addedBy(facts, bet) / facts.pot;

/** Folds a bet needs that never wins when called, for a bet of `size` pots. */
export const pureBluffFolds = (size: number): number => size / (1 + size);

/** Share of hands `defenders` players each have to keep so that such a bluff does not pay by itself. */
export const minimumDefence = (size: number, defenders = 1): number => 1 - pureBluffFolds(size) ** (1 / defenders);

/**
 * Folds at which a raise before the flop pays with any two cards: the chips the
 * raiser put in, as a share of the pot they now lie in.
 */
export function anyTwoFolds(facts: DecisionFacts, raiser: VillainFacts): number {
  const blinds: Partial<Record<Position, number>> = { SB: 0.5, BB: 1 };
  const posted = (blinds[raiser.position] ?? 0) * facts.bb;
  return clamp01((inFront(facts) + facts.toCall - posted) / facts.pot);
}

/** Win chance needed to call a bet of `size` pots. */
export const callPrice = (size: number): number => size / (1 + 2 * size);

/** Win chance needed to put in everything that is left, if the opponent does too. What went in before is gone. */
export const stackOffPrice = ({ effective, pot, toCall }: Pick<DecisionFacts, 'effective' | 'pot' | 'toCall'>): number =>
  effective / (pot + 2 * effective - toCall);

/** Chips that have to be won on later streets, on average per hit, before a draw pays for its call. */
export const missingWinnings = (hit: number, toCall: number, pot: number): number =>
  hit > 0 ? ((1 - hit) / hit) * toCall - pot : Infinity;
