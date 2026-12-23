/**
 * Bet sizing: from "75% of the pot" to cents and back, the presets of the dock
 * and the curve of the slider. Amounts are always "to": the player's total
 * commitment on this street.
 */
import { legal } from './rules';
import type { Cents, HandState } from './types';

/** All that sizing depends on. Every function here takes these facts or the state they come from. */
export interface BetFacts {
  /** Everything in the middle, live bets included. */
  readonly pot: Cents;
  readonly currentBet: Cents;
  readonly toCall: Cents;
  readonly min: Cents;
  readonly max: Cents;
  /** Sizes are rounded to multiples of this. */
  readonly chip: Cents;
}

/** Null when the player whose turn it is may not bet or raise. */
export function betFacts(state: HandState): BetFacts | null {
  const options = legal(state);
  if (!options?.raise) return null;
  const { min, max } = options.raise;
  return { pot: state.pot, currentBet: state.currentBet, toCall: options.toCall, min, max, chip: state.config.chip };
}

function factsOf(source: HandState | BetFacts): BetFacts {
  if (!('players' in source)) return source;
  const facts = betFacts(source);
  if (!facts) throw new Error('Nobody may bet or raise here.');
  return facts;
}

const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x));

/** The nearest sensible amount: on the chip grid or exactly the minimum, and all-in rather than a crumb behind. */
export function snapAmount(source: HandState | BetFacts, amount: number): Cents {
  const { min, max, chip } = factsOf(source);
  const to = amount <= min ? min : clamp(Math.round(amount / chip) * chip, min, max);
  return max - to < chip ? max : to;
}

/** Pot-relative sizes count the call first: a pot-size raise is the call plus the whole pot after it. */
const potAfterCall = ({ pot, toCall }: BetFacts): Cents => pot + toCall;

/** Total for a bet or raise of `fraction` pots. */
export function raiseTo(source: HandState | BetFacts, fraction: number): Cents {
  const facts = factsOf(source);
  return snapAmount(facts, facts.currentBet + fraction * potAfterCall(facts));
}

/** The inverse of `raiseTo`: 1.17 for a raise of 117% of the pot. */
export function potFraction(source: HandState | BetFacts, to: Cents): number {
  const facts = factsOf(source);
  return (to - facts.currentBet) / potAfterCall(facts);
}

/* ------------------------------------------------------------------ */
/* Presets                                                             */
/* ------------------------------------------------------------------ */

export interface Preset {
  readonly kind: 'bb' | 'times' | 'pot' | 'min' | 'all-in';
  /** "2.5 bb", "3x", "75%", "Min", "All-in" */
  readonly label: string;
  readonly to: Cents;
}

const OPENS_BB = [2, 2.5, 3];
const THREE_BETS = [3, 4];
/** From the second re-raise on, smaller multiples already put in a large part of the stack. */
const LATER_RAISES = [2.2, 2.5, 3];
const POT_SHARES = [0.33, 0.5, 0.75, 1, 1.5];

interface Size {
  readonly kind: Preset['kind'];
  readonly label: string;
  readonly amount: number;
}

function preflopSizes({ config, events, currentBet }: HandState): Size[] {
  const played = events.flatMap((e) => (e.t === 'action' ? [e.action.kind] : []));
  const raises = played.filter((kind) => kind === 'raise').length;
  if (raises > 0) {
    const multiples = raises === 1 ? THREE_BETS : LATER_RAISES;
    return multiples.map((times) => ({ kind: 'times', label: `${times}x`, amount: times * currentBet }));
  }
  // Every limper adds one big blind to a sensible opening size.
  const limpers = played.filter((kind) => kind === 'call').length;
  return OPENS_BB.map((size) => ({ kind: 'bb', label: `${size + limpers} bb`, amount: (size + limpers) * config.bb }));
}

const postflopSizes = (facts: BetFacts): Size[] =>
  POT_SHARES.map((share) => ({
    kind: 'pot',
    label: `${Math.round(share * 100)}%`,
    amount: facts.currentBet + share * potAfterCall(facts),
  }));

/** Sizes worth a button, smallest first, all-in last. Empty when the player may not bet or raise. */
export function presets(state: HandState): readonly Preset[] {
  const facts = betFacts(state);
  if (!facts) return [];
  const sizes = state.street === 0 ? preflopSizes(state) : postflopSizes(facts);
  const byAmount = new Map<Cents, Preset>();
  for (const { kind, label, amount } of sizes) {
    const to = snapAmount(facts, amount);
    // A size below the minimum becomes the minimum, and says so.
    const preset: Preset = amount < facts.min ? { kind: 'min', label: 'Min', to } : { kind, label, to };
    if (to < facts.max) byAmount.set(to, preset);
  }
  return [...byAmount.values(), { kind: 'all-in', label: 'All-in', to: facts.max }];
}

/* ------------------------------------------------------------------ */
/* Slider                                                              */
/* ------------------------------------------------------------------ */

/** Exponent of the track: a pot-size bet sits in the middle, so small sizes get the room they need. */
function trackCurve(facts: BetFacts): number {
  const { min, max } = facts;
  const pot = facts.currentBet + potAfterCall(facts);
  if (pot <= min || pot >= max) return 1;
  return Math.max(1, Math.log((pot - min) / (max - min)) / Math.log(0.5));
}

/** Amount at a slider position between 0 (minimum) and 1 (maximum). */
export function sliderToAmount(source: HandState | BetFacts, position: number): Cents {
  const facts = factsOf(source);
  const { min, max } = facts;
  return snapAmount(facts, min + (max - min) * clamp(position, 0, 1) ** trackCurve(facts));
}

/** Slider position of an amount. */
export function amountToSlider(source: HandState | BetFacts, to: Cents): number {
  const facts = factsOf(source);
  const { min, max } = facts;
  if (max <= min) return 1;
  return clamp((to - min) / (max - min), 0, 1) ** (1 / trackCurve(facts));
}
