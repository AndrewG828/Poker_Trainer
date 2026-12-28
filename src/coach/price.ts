/** Prices: what a call needs, and how often a bet has to work. */
import type { DecisionFacts, OptionFacts } from '@/brain/types';
import { chanceSpan } from './doubt';
import { addedBy, callEndsBetting, chosenOption, clamp01, findKind, foldsAreKnown, highestEv, LIVE, ofClass, optionClass, played } from './facts';
import type { PriceBar } from './types';
import { percent, percentSpan } from './words';

/** Share of the final pot the hero pays, which is the win chance a call needs. */
export const needed = (facts: DecisionFacts): number =>
  facts.toCall > 0 ? facts.toCall / (facts.pot + facts.toCall) : 0;

export function chanceText(facts: DecisionFacts): string {
  const span = chanceSpan(facts);
  return span ? percentSpan(span) : percent(facts.equity);
}

export function isCloseToPrice(facts: DecisionFacts): boolean {
  const span = chanceSpan(facts);
  return facts.toCall > 0 && span !== null && span[0] <= needed(facts) && needed(facts) <= span[1];
}

/** What the hand is worth after a call, later streets included, as a share of the pot. */
export function playsLike(facts: DecisionFacts): number | null {
  const call = findKind(facts, 'call');
  if (!call) return null;
  return clamp01((call.ev + facts.toCall) / (facts.pot + facts.toCall));
}

/**
 * Later streets rarely take more than half of a win chance. A value far below
 * that is a flaw of the solution, not a figure to quote.
 */
export const isPlausible = (likes: number, had: number): boolean => likes >= 0.4 * had;

/**
 * "Plays like" as a figure to show: what later bets and the players behind make
 * of the win chance. Null where it says nothing, because nothing can follow the
 * call, because the hand is worth more than the pot, which is no chance any more,
 * or because only a flaw of the solution explains the value.
 */
export function shownLikes(facts: DecisionFacts): number | null {
  const likes = playsLike(facts);
  if (likes === null || facts.street === 3 || (callEndsBetting(facts) && facts.behind === 0)) return null;
  return likes < 0.995 && isPlausible(likes, facts.equity) ? likes : null;
}

/**
 * Best result without betting or raising: a check, or the better of calling and
 * folding. Never below zero, because the hand can still be given up later.
 */
export function quietEv(facts: DecisionFacts): number {
  const quiet = facts.options.filter((o) => optionClass(o) !== 'aggressive');
  return Math.max(0, highestEv(quiet)?.ev ?? 0);
}

/** Average result of a bet that is called and then shown down. */
function valueWhenCalled(facts: DecisionFacts, bet: OptionFacts, equity: number): number {
  const added = addedBy(facts, bet);
  return equity * (facts.pot + 2 * added - facts.toCall) - added;
}

/** Folds at which a bet that is worth `called` when it gets called is as good as `quiet`. */
function breakEvenFolds(pot: number, called: number, quiet: number): number {
  if (called >= quiet) return 0;
  return called >= pot ? 1 : clamp01((quiet - called) / (pot - called));
}

/** Two results this close, as a share of the pot, tell the same story. */
const ROUGHLY_EQUAL = 0.05;
/** A hand worth this share of the pot without a bet has next to nothing to win from folds. */
const NEARLY_ALL = 0.9;

export interface FoldMaths {
  /** Share of folds that makes the bet better than not betting. */
  readonly needed: number;
  readonly folds: number;
  readonly equityWhenCalled: number;
  /**
   * False where the hand is worth about the whole pot without a bet, or even
   * more: a fold wins next to nothing there or costs money, so no number of them
   * can be the reason for a bet.
   */
  readonly foldsHelp: boolean;
}

/**
 * Folds a bet needs against folds it gets.
 *
 * Once a call ends the hand (river, all-in) the value of being called follows
 * from the equity alone. Before that it does not: later streets can make it
 * worth far more or far less. There it is taken from the solver's result, which
 * is `folds * pot + (1 - folds) * called`. The same is done where raises move
 * the result away from the plain formula, so the bar always accounts for what
 * the verdict charges. After an all-in no later street can explain a difference:
 * null where its result does not follow from the formula.
 */
export function foldMaths(facts: DecisionFacts, bet: OptionFacts): FoldMaths | null {
  if (!bet.response) return null;
  const { fold: folds, equityWhenCalled } = bet.response;
  const { pot } = facts;
  const quiet = quietEv(facts);
  const shownDown = valueWhenCalled(facts, bet, equityWhenCalled);
  const plain = breakEvenFolds(pot, shownDown, quiet);
  const gain = bet.ev - quiet;
  const plainGain = folds * pot + (1 - folds) * shownDown - quiet;
  const agrees =
    (folds >= plain) === (gain >= 0) && Math.abs(plainGain - gain) <= Math.max(ROUGHLY_EQUAL * pot, Math.abs(gain) / 2);
  if (bet.allIn && !agrees) return null;
  const isPlain = agrees && (facts.street === 3 || bet.allIn);
  const called = folds >= 1 || isPlain ? shownDown : (bet.ev - folds * pot) / (1 - folds);
  return { needed: breakEvenFolds(pot, called, quiet), folds, equityWhenCalled, foldsHelp: quiet < NEARLY_ALL * pot };
}

/** The bet to talk about when the hero did not bet: the best one balanced play uses, else the best of all. */
export function candidateBet(facts: DecisionFacts): OptionFacts | undefined {
  const bets = ofClass(facts.options, 'aggressive').filter((o) => o.response !== null);
  return highestEv(bets.filter((o) => o.freq >= LIVE)) ?? highestEv(bets);
}

function betBar(facts: DecisionFacts, bet: OptionFacts): PriceBar | null {
  const maths = foldsAreKnown(facts) ? foldMaths(facts, bet) : null;
  if (!maths) return null;
  // Where folds are not what the bet is about, a mark for them would only mislead.
  if (!maths.foldsHelp && (maths.needed > 0 || bet.ev < quietEv(facts))) return null;
  return {
    kind: 'bet',
    foldsNeeded: maths.needed,
    folds: maths.folds,
    equityWhenCalled: maths.equityWhenCalled,
  };
}

/** Did the price or the fold chance justify the play? Null when there is nothing to measure. */
export function priceBar(facts: DecisionFacts): PriceBar | null {
  const me = chosenOption(facts);
  const did = me && optionClass(me);
  if (me && did === 'aggressive') return betBar(facts, me);
  // A hand thrown away for nothing had no price, and no bet would have been its measure.
  if (did === 'fold' && facts.toCall === 0) return null;
  // First in, the question is whether to raise. The price of a call only matters to those who make one or should.
  const best = highestEv(played(facts.options));
  const isAboutCalling = facts.spot !== 'open' || did === 'passive' || (best !== undefined && optionClass(best) === 'passive');
  if (facts.toCall > 0 && isAboutCalling) {
    const span = chanceSpan(facts);
    return { kind: 'call', needed: needed(facts), had: facts.equity, ...(span && { span }), playsLike: shownLikes(facts) };
  }
  const bet = candidateBet(facts);
  return bet ? betBar(facts, bet) : null;
}
