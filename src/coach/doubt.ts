import type { DecisionFacts, OptionFacts, VillainFacts } from '@/brain/types';
import { CLASS_COUNT, COMBO_CLASS, COMBOS, suitOf } from '@/poker/cards';
import { holding, score, type MadeHand } from '@/poker/evaluator';
import { allHands } from '@/poker/ranges';
import type { ActionKind } from '@/poker/types';
import { addedBy, optionClass } from './facts';

const GAP_ERROR_BY_STREET = [0, 0.007, 0.011, 0.021] as const;
const CALL_ERROR_BY_STREET = [0, 0.02, 0.025, 0.01] as const;
const WAITING_ERROR = 0.02;
const JUST_CALLING_A_SET = { threeSuits: 0.08, fewerSuits: 0.05, inACrowd: 0.25 } as const;
const SHOVE_OR_FOLD_ERROR = 0.007;
const RARE_LINE = 1.5;
const FEW_COMBOS = 2;
const CROWD_GAP_ERROR = 0.03;
const CROWD_BET_ERROR = 0.1;
const CROWD_NOISE_SHARE = 0.5;

const ERROR_PER_OPEN_SHARE = 0.7;
const MOST_CHANCE_ERROR = 0.09;
const TOLD_AS_SPAN = 0.03;
const SPAN_IN_ERRORS = 1.28;

const CHART_ERROR_BB = 0.03;
const UNSEEN_FLOP_ERROR = { one: 0.016, several: 0.04, reraisedHeadsUp: 0.035, reraised: 0.055 } as const;

const STRONG: ReadonlySet<MadeHand> = new Set<MadeHand>(['two-pair', 'trips', 'set', 'straight', 'flush', 'full-house', 'quads', 'straight-flush']);

const isRare = ({ street, spot, villains }: DecisionFacts): boolean =>
  street > 1 && (spot === 'vs-raise' || villains.some(({ combos }) => combos < FEW_COMBOS));

const rarity = (facts: DecisionFacts): number => (isRare(facts) ? RARE_LINE : 1);

function openShares({ hole, board }: DecisionFacts, { grid }: VillainFacts): number {
  const mine = score([...hole, ...board]);
  const possible = allHands([...hole, ...board]);
  const held = new Float64Array(CLASS_COUNT);
  const beaten = new Float64Array(CLASS_COUNT);
  COMBOS.forEach((cards, combo) => {
    const cls = COMBO_CLASS[combo];
    const weight = grid[cls] * possible[combo];
    if (weight === 0) return;
    const theirs = score([...cards, ...board]);
    held[cls] += weight;
    beaten[cls] += weight * (mine > theirs ? 1 : mine === theirs ? 0.5 : 0);
  });
  const all = held.reduce((a, b) => a + b, 0);
  if (all === 0) return 0;
  const chance = beaten.reduce((a, b) => a + b, 0) / all;
  return Math.hypot(...held.map((weight, cls) => ((beaten[cls] - chance * weight) / all) * Math.sqrt(1 - grid[cls])));
}

function riverChanceError(facts: DecisionFacts): number {
  const { villains, equity, pot, toCall } = facts;
  const beatsTheOthers = (me: number): number => villains.reduce((chance, { beaten }, i) => (i === me ? chance : chance * beaten), 1);
  const open = Math.hypot(...villains.map((v, i) => openShares(facts, v) * beatsTheOthers(i)));
  const usual = Math.min(MOST_CHANCE_ERROR, ERROR_PER_OPEN_SHARE * open) * rarity(facts);
  if (toCall === 0) return usual;
  const fromThePrice = Math.abs(equity - toCall / (pot + toCall));
  return Math.min(usual, 0.01 + 0.8 * fromThePrice);
}

const knownErrors = new WeakMap<DecisionFacts, number>();

export function chanceError(facts: DecisionFacts): number {
  if (facts.street !== 3) return 0;
  const error = knownErrors.get(facts) ?? riverChanceError(facts);
  knownErrors.set(facts, error);
  return error;
}

export function chanceSpan(facts: DecisionFacts): readonly [number, number] | null {
  const error = chanceError(facts);
  if (error < TOLD_AS_SPAN) return null;
  const at = (errors: number): number => Math.round(20 * (facts.equity + errors * error)) / 20;
  return [Math.max(0, at(-SPAN_IN_ERRORS)), Math.min(1, at(SPAN_IN_ERRORS))];
}

function justCallingError({ opponents, board }: DecisionFacts): number {
  if (opponents > 1) return JUST_CALLING_A_SET.inACrowd;
  if (board.length > 3) return 0;
  return new Set(board.map(suitOf)).size === 3 ? JUST_CALLING_A_SET.threeSuits : JUST_CALLING_A_SET.fewerSuits;
}

function waitingError(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): number {
  const { street, toCall, hole, board } = facts;
  const [quiet, bet] = (['passive', 'aggressive'] as const).map((kind) => [a, b].find((o) => optionClass(o) === kind));
  if (!quiet || !bet || street === 3) return 0;
  const { made } = holding(hole, board);
  if (made === 'set' && toCall > 0 && quiet.ev < bet.ev) return justCallingError(facts);
  return street === 1 && STRONG.has(made) ? WAITING_ERROR : 0;
}

const isShove = (option: OptionFacts): boolean => option.allIn && optionClass(option) === 'aggressive';

export function gapError(facts: DecisionFacts, a: OptionFacts, b: OptionFacts): number {
  const { street, pot, toCall, effective, opponents, behind } = facts;
  const sampled = Math.hypot(a.noise, b.noise);
  if (street === 0) return sampled;
  const isCrowd = opponents > 1;
  const ofCrowd = toCall > 0 && street < 3 ? CROWD_BET_ERROR : CROWD_GAP_ERROR;
  const noise = isCrowd ? CROWD_NOISE_SHARE * sampled : sampled;
  const kinds = [a, b].map(optionClass);
  const isFoldOnTheRiver = street === 3 && opponents === 1 && kinds.includes('fold');
  const isPriceAlone = isFoldOnTheRiver && behind === 0 && kinds.includes('passive');
  const larger = Math.min(effective, Math.max(addedBy(facts, a), addedBy(facts, b)));
  const potOnceCalled = pot + 2 * larger - toCall;
  if (isFoldOnTheRiver && [a, b].some(isShove)) return Math.hypot(noise, SHOVE_OR_FOLD_ERROR * potOnceCalled);
  const ofGap = isPriceAlone ? 0 : (isCrowd ? ofCrowd : GAP_ERROR_BY_STREET[street]) * rarity(facts);
  const ofCall = kinds.includes('fold') ? Math.hypot(CALL_ERROR_BY_STREET[street] * rarity(facts), chanceError(facts)) : 0;
  return Math.hypot(noise, Math.hypot(ofGap, waitingError(facts, a, b)) * potOnceCalled, ofCall * (pot + toCall));
}

export interface ChartSpot {
  readonly potBbOnceCalled: number;
  readonly players: number;
  readonly rivals: number;
  readonly raises: number;
  readonly canBetLater: boolean;
}

function unseenFlopError({ players, rivals, raises }: ChartSpot): number {
  if (raises > 1) return players === 2 ? UNSEEN_FLOP_ERROR.reraisedHeadsUp : UNSEEN_FLOP_ERROR.reraised;
  return rivals > 1 ? UNSEEN_FLOP_ERROR.several : UNSEEN_FLOP_ERROR.one;
}

/** The engine has the same rule for the decisions of real hands (`facts` in engine/src/session.rs). A test compares the two. */
export function chartNoise(kind: ActionKind, spot: ChartSpot): number {
  if (!spot.canBetLater || !(kind === 'call' || kind === 'check')) return CHART_ERROR_BB;
  return Math.hypot(CHART_ERROR_BB, unseenFlopError(spot) * spot.potBbOnceCalled);
}
