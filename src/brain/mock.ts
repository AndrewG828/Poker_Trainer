/**
 * A stand-in for the real brain: no WASM, no workers, the same answer every
 * time. For UI work and tests.
 *
 * It plays and judges sensibly, but it is not a solver. Before the flop it goes
 * by an order of the 169 starting hands and by how many of them are worth a
 * raise or a call in each spot. After the flop it goes by the win chance of every
 * possible hand against everything the others can have, and assumes opponents who
 * fold about as often as the price demands.
 *
 * All statements about a decision come from one analysis. Values, frequencies,
 * ranges and the answers of the opponents therefore always fit together.
 */
import {
  classCells,
  classFromName,
  COMBO_COUNT,
  COMBOS,
  comboIndex,
  newDeck,
  seededRng,
} from '@/poker/cards';
import { equities } from '@/poker/equity';
import {
  allHands,
  averageOver,
  fromGrid,
  massAgainst,
  massOf,
  massWithout,
  Runouts,
  toGrid,
  type Range,
} from '@/poker/ranges';
import {
  act,
  bigBlindSeat,
  createHand,
  HERO,
  legal,
  MAX_PLAYERS,
  MIN_PLAYERS,
  positionOf,
  postflopOrder,
  preflopOrder,
  smallBlindSeat,
} from '@/poker/rules';
import { betFacts, raiseTo, snapAmount } from '@/poker/sizing';
import type { Action, Card, Cents, HandConfig, HandState, Legal, Street } from '@/poker/types';
import { viewAt } from '@/poker/view';
import { aggressorOn, allInValue, contenders, decisionFacts, remaining, rivalsOf, spotOf } from './facts';
import type {
  BotDecision,
  BotStyle,
  Brain,
  ChartNode,
  DecisionFacts,
  LuckPoint,
  OptionFacts,
  ReadFacts,
  SeatProfile,
  Tendency,
  TendencyKey,
  Tier,
} from './types';

interface MockOptions {
  /** Pretended thinking time per decision in ms. */
  readonly delay?: number;
}

/* ------------------------------------------------------------------ */
/* Vocabulary                                                          */
/* ------------------------------------------------------------------ */

/** Rarer than this counts as never. */
const LIVE = 0.035;

/** Numbers by combination, in the order of `COMBOS`. */
type ByCombo = Float32Array;

/** The range of a player who has not done anything yet. */
const EVERYTHING = allHands();

/** The hand at one moment, and what everybody can hold then. */
interface Moment {
  readonly state: HandState;
  /** By seat. Whoever folds keeps their last range. */
  readonly ranges: readonly Range[];
}

/** How one opponent answers a bet. */
interface Answer {
  readonly range: Range;
  /** The part of the range that calls or raises. */
  readonly stays: Range;
  /** Share of the range that raises. */
  readonly raises: number;
}

interface Option {
  readonly action: Action;
  readonly allIn: boolean;
  /** In cents, compared with folding. */
  readonly ev: ByCombo;
  readonly freq: ByCombo;
  /** Bets and raises only. */
  readonly answers: (() => readonly Answer[]) | null;
}

/** What balanced play does with every hand the player to act can have. */
interface Analysis {
  readonly seat: number;
  readonly options: readonly Option[];
  /** Win chance of the player's hands against the opponents. */
  readonly equity: () => ByCombo;
  /** Win chance of any hand against the player's range. */
  readonly strength: () => ByCombo;
}

const lazy = <T>(make: () => T): (() => T) => {
  let value: T | undefined;
  return () => (value ??= make());
};

const clamp = (x: number, low: number, high: number): number => Math.min(high, Math.max(low, x));
const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const isAggressive = ({ kind }: Action): boolean => kind === 'bet' || kind === 'raise';
const isSame = (a: Action, b: Action): boolean => a.kind === b.kind && a.to === b.to;
const optionFor = ({ options }: Analysis, action: Action): Option | undefined => options.find((o) => isSame(o.action, action));

/** What the pot comes to if `seat` adds this much and nobody else adds anything. Uncalled chips do not count. */
const potWith = ({ players }: HandState, seat: number, added: Cents): Cents =>
  sum(players.map((p, i) => (i === seat ? p.total + added : Math.min(p.total, players[seat].total + added))));

/** The most `seat` can still lose, and the most it can win if everybody pays it off. */
function stakesOf(state: HandState, seat: number): { readonly lose: Cents; readonly win: Cents } {
  const { players, pot } = state;
  const reach = players[seat].bet + players[seat].stack;
  const rivals = rivalsOf(state, seat).map((i) => players[i]);
  return {
    lose: Math.min(reach, Math.max(...rivals.map((p) => p.bet + p.stack))) - players[seat].bet,
    win: pot + sum(rivals.map((p) => Math.min(p.stack, reach - p.bet))),
  };
}

/** `seat` acts after `other` on every later street. */
function actsAfter({ config }: HandState, seat: number, other: number): boolean {
  const order = postflopOrder(config);
  return order.indexOf(seat) > order.indexOf(other);
}

interface FacedBet {
  readonly seat: number;
  /** Chips the bettor put in, and how many of them only matched an earlier bet. */
  readonly added: Cents;
  readonly matched: Cents;
  /** Pot before the bet. */
  readonly pot: Cents;
  /** Players who could give up. */
  readonly canFold: number;
}

/** The last bet or raise on this street. */
function facedBet({ config, events, street }: HandState): FacedBet | null {
  const index = events.findLastIndex((e) => e.t === 'action' && e.street === street && isAggressive(e.action));
  const bet = events[index];
  if (bet?.t !== 'action') return null;
  const { pot, seats } = viewAt(config, events, index);
  const inFront = seats[bet.seat].bet;
  const highest = Math.max(...seats.map((s) => s.bet), street === 0 ? config.bb : 0);
  return {
    seat: bet.seat,
    added: bet.action.to - inFront,
    matched: highest - inFront,
    pot,
    canFold: seats.filter((s, i) => i !== bet.seat && !s.folded && s.stack > 0).length,
  };
}

/**
 * How often each opponent gives up against a bet: together just often enough that
 * a bluff with nothing at all wins this share of the pot, whatever its size.
 */
const foldingTo = (added: Cents, pot: Cents, players: number, bluffWins = -0.02): number =>
  clamp((added + bluffWins * pot) / (added + pot), 0.02, 0.95) ** (1 / Math.max(1, players));

/** Seat of the last bet or raise on a street, or -1. */
/* ------------------------------------------------------------------ */
/* Win chances                                                         */
/* ------------------------------------------------------------------ */

const KEPT_BOARDS = 16;
const boards = new Map<string, Runouts>();

function runoutsOn(board: readonly Card[]): Runouts {
  const key = board.join();
  let runouts = boards.get(key);
  if (!runouts) {
    runouts = new Runouts(board);
    boards.set(key, runouts);
    const oldest = [...boards.keys()].find((k) => k !== '');
    if (boards.size > KEPT_BOARDS && oldest !== undefined) boards.delete(oldest);
  }
  return runouts;
}

const against = new WeakMap<Range, Map<Runouts, ByCombo>>();

/** Shares of the pot against these ranges. Answers for a single range are kept, everybody behind asks the same. */
function sharesAgainst(runouts: Runouts, ranges: readonly Range[]): ByCombo {
  if (ranges.length !== 1) return runouts.shares(ranges.map((range) => ({ range })));
  const [range] = ranges;
  const known = against.get(range) ?? new Map<Runouts, ByCombo>();
  against.set(range, known);
  const shares = known.get(runouts) ?? runouts.shares([{ range }]);
  known.set(runouts, shares);
  return shares;
}

/** The chances that follow from an analysis of `moment`. */
function chances({ state, ranges }: Moment, seat: number): Pick<Analysis, 'equity' | 'strength'> {
  const runouts = runoutsOn(state.board);
  return {
    equity: lazy(() => sharesAgainst(runouts, contenders(state, seat).map((i) => ranges[i]))),
    strength: lazy(() => sharesAgainst(runouts, [ranges[seat]])),
  };
}

/**
 * Frequencies that follow from values: nearly equal options are mixed, clearly
 * worse ones are never taken. A higher value never gets a lower frequency.
 */
function mixOf(values: readonly ByCombo[], temperature: number): ByCombo[] {
  const mix = values.map(() => new Float32Array(COMBO_COUNT));
  const parts = new Float64Array(values.length);
  for (let combo = 0; combo < COMBO_COUNT; combo++) {
    let best = -Infinity;
    for (const value of values) best = Math.max(best, value[combo]);
    let all = 0;
    for (let i = 0; i < values.length; i++) all += parts[i] = Math.exp((values[i][combo] - best) / temperature);
    let kept = 0;
    for (let i = 0; i < values.length; i++) kept += parts[i] = parts[i] / all < LIVE ? 0 : parts[i];
    for (let i = 0; i < values.length; i++) mix[i][combo] = parts[i] / kept;
  }
  return mix;
}

/* ------------------------------------------------------------------ */
/* Before the flop                                                     */
/* ------------------------------------------------------------------ */

const STRONGEST_FIRST =
  'AA KK QQ AKs JJ AQs AKo TT AJs KQs 99 ATs KJs AQo 88 QJs KTs A9s 77 JTs QTs AJo A8s A5s KQo 66 T9s K9s A7s A4s ATo ' +
  '55 A6s KJo A3s J9s Q9s 98s 44 A2s K8s QJo KTo 33 87s K7s T8s 76s 22 JTo K6s QTo A9o Q8s J8s 65s K5s 97s 54s A8o K4s ' +
  'K3s 86s Q7s K9o T9o 75s A5o K2s Q6s J9o A7o Q9o T7s J7s 64s 96s Q5s A4o 98o 53s Q4s A6o A3o 85s Q3s K8o J6s T6s Q2s ' +
  '43s A2o T8o J5s 74s J8o 87o K7o Q8o J4s 95s 63s 97o K6o J3s T5s 52s 84s T4s 76o J2s K5o 42s T3s 94s 86o T7o 65o K4o ' +
  'T2s 73s 93s 32s Q7o J7o 96o K3o 62s 54o 92s 83s 75o Q6o K2o 82s 72s Q5o 85o 64o J6o T6o Q4o 95o 53o Q3o J5o 74o Q2o ' +
  '43o J4o T5o 84o 63o J3o T4o 94o 52o J2o T3o 73o 42o 93o T2o 62o 83o 92o 32o 82o 72o';

const ORDER = STRONGEST_FIRST.split(' ').map(classFromName);

/** For each starting hand: which share of a range is stronger, half of the hand's own part included. */
function placesIn(range: Range): number[] {
  const parts = toGrid(range, EVERYTHING).map((weight, cls) => weight * classCells[cls].combos);
  const mass = sum(parts);
  const places = parts.map(() => 0);
  let stronger = 0;
  for (const cls of ORDER) {
    places[cls] = (stronger + Math.max(1, parts[cls]) / 2) / mass;
    stronger += parts[cls];
  }
  return places;
}

/** Re-raises that are bluffs: hands that block strong ones and still have something when called. */
const BLUFFS = [
  [],
  ['A5s', 'A4s', 'A3s', 'A2s', 'K6s', 'K5s', '76s', '65s', '54s'].map(classFromName),
  ['A5s', 'A4s', 'KTs'].map(classFromName),
  ['A5s'].map(classFromName),
];

/** Share of hands worth an opening raise, by number of players who still act. */
const OPENS = [0, 0.38, 0.45, 0.275, 0.215, 0.175, 0.15, 0.13];

/** A raise that takes this share of the stack goes all-in right away. */
const COMMITTED = 0.36;
/** Depth in big blinds up to which going all-in is also an option, by number of raises so far. */
const JAM_DEPTH = [12, 26, 60, Infinity];

interface PreflopLine {
  readonly raises: number;
  /** Calls since the last raise. */
  readonly callers: number;
  /** Seat of the last raise, or -1. */
  readonly raiser: number;
}

function preflopLine({ events }: HandState): PreflopLine {
  let line: PreflopLine = { raises: 0, callers: 0, raiser: -1 };
  for (const e of events) {
    if (e.t !== 'action' || e.street > 0) continue;
    if (e.action.kind === 'raise') line = { raises: line.raises + 1, callers: 0, raiser: e.seat };
    if (e.action.kind === 'call') line = { ...line, callers: line.callers + 1 };
  }
  return line;
}

/** Shares are of the hands the player can have here, strongest first. */
interface PreflopPlan {
  readonly raise: number;
  /** Raises and calls. */
  readonly enter: number;
  /** Calling is not something balanced play does here. */
  readonly raiseOrFold: boolean;
}

/** How many hands to play, close to what solvers do with 100 big blinds. */
function preflopPlan({ state, ranges }: Moment, { seat, toCall }: Legal, line: PreflopLine): PreflopPlan {
  const { config, pot, ever } = state;
  const isBig = seat === bigBlindSeat(config);
  const isSmall = seat === smallBlindSeat(config);
  const plan = (raise: number, enter: number, raiseOrFold = false): PreflopPlan => ({ raise, enter, raiseOrFold });
  if (line.raises === 0) {
    if (isBig) return plan(0.17 / Math.max(1, line.callers), 1.2);
    if (config.seats.length === 2) return plan(0.76, 0.88);
    const order = preflopOrder(config);
    const opens = OPENS[order.length - 1 - order.indexOf(seat)];
    if (line.callers > 0) return plan(0.7 * opens, isSmall ? 0.6 : opens + 0.12);
    return isSmall ? plan(opens, 0.62) : plan(opens, 0.8 * opens, true);
  }
  const theirs = massOf(ranges[line.raiser]) / COMBO_COUNT;
  /** More hands for a good price, fewer for a bad one. */
  const priced = (share: number, usualPrice: number): number => share * ((usualPrice * (pot + toCall)) / toCall) ** 1.2;
  if ((ever & (1 << seat)) !== 0) {
    if (line.raises === 1) return plan(0.06, priced(0.58, 0.27));
    if (line.raises === 2) return plan(0.11, priced(actsAfter(state, seat, line.raiser) ? 0.54 : 0.44, 0.33));
    return plan(0.22, priced(0.5, 0.3));
  }
  if (line.raises > 1) return plan(0.02, 0.035 + 0.1 * theirs);
  if (isBig) return plan(0.26 * theirs, priced(0.15 + 0.85 * theirs, 0.27));
  if (isSmall) return plan(0.02 + 0.2 * theirs, priced(0.05 + 0.25 * theirs, 0.34));
  return plan(0.3 * theirs, priced(0.07 + 0.3 * theirs, 0.385));
}

function preflopRaises(state: HandState, seat: number, line: PreflopLine): Action[] {
  const facts = betFacts(state);
  if (!facts) return [];
  const { config, currentBet } = state;
  const isLast = line.raiser >= 0 && actsAfter(state, seat, line.raiser);
  const opening = (seat === smallBlindSeat(config) && config.seats.length > 2 ? 3 : 2.5) + line.callers;
  const times = line.raises === 1 ? (isLast ? 3 : 4.4) + line.callers : line.raises === 2 && !isLast ? 2.6 : 2.2;
  const to = snapAmount(facts, line.raises === 0 ? opening * config.bb : times * currentBet);
  const allIn: Action = { kind: 'raise', to: facts.max };
  if (to > COMMITTED * facts.max) return [allIn];
  const raise: Action = { kind: 'raise', to };
  return facts.max <= JAM_DEPTH[Math.min(3, line.raises)] * config.bb ? [raise, allIn] : [raise];
}

/** Rises without limit towards the best hands, 0 at the last hand worth playing. */
const gain = (limit: number, place: number): number => (place < limit ? Math.log(limit / place) ** 1.6 : 0);
/** 0 at the last hand worth playing, 1 for the worst ones. */
const loss = (limit: number, place: number, width: number): number =>
  place > limit ? 1 - Math.exp((limit - place) / width) : 0;

function analysePreflop(moment: Moment, options: Legal, extra: Action | null): Analysis {
  const { state, ranges } = moment;
  const { config, players, pot } = state;
  const { seat, toCall, raise } = options;
  const me = players[seat];
  const rivals = rivalsOf(state, seat);
  const line = preflopLine(state);
  const plan = preflopPlan(moment, options, line);
  const facts = chances(moment, seat);
  const places = placesIn(ranges[seat]);
  const sizes = preflopRaises(state, seat, line);
  const usual = sizes.find((a) => a.to !== raise?.max)?.to ?? raise?.max ?? 0;

  // Values grow with what is at stake, but even aces cannot win more than there is.
  const unit = 0.1 * (pot + toCall) + 0.25 * config.bb;
  const most = 0.8 * (pot + Math.max(...rivals.map((i) => Math.min(players[i].stack, me.bet + me.stack - players[i].bet))));
  const limited = (value: number): number => (value > 0 ? most * (1 - Math.exp(-value / most)) : value);
  // When a call decides about most of the stack, only the win chance counts.
  const isDecisive = toCall > COMMITTED * me.stack || rivals.every((i) => players[i].stack === 0);
  const callingFor = potWith(state, seat, toCall);
  const free = toCall === 0 ? 0.2 * pot : 0;
  const quiet = isDecisive
    ? toGrid(facts.equity(), EVERYTHING).map((equity) => equity * callingFor - toCall)
    : places.map((place) =>
        limited(free + unit * gain(plan.enter, place) - 0.5 * toCall * loss(plan.enter, place, 0.2)),
      );
  const bluffs = BLUFFS[Math.min(3, line.raises)];
  const raising = places.map((place, cls) => {
    if (plan.raiseOrFold) return limited(unit * gain(plan.raise, place) - 0.4 * usual * loss(plan.raise, place, 0.2));
    if (bluffs.includes(cls) && place < 1.7 * plan.enter) return Math.max(0, quiet[cls]) + unit * (0.015 - 0.03 * (cls % 2));
    return quiet[cls] + limited(unit * (0.25 * gain(plan.raise, place) - 2 * loss(plan.raise, place, 0.15)));
  });

  const valueOf = (action: Action): readonly number[] => {
    if (action.kind === 'fold') return quiet.map(() => 0);
    if (!isAggressive(action)) return quiet;
    if (action.to === raise?.max && usual !== raise.max) {
      // All-in instead of the usual raise: good for hands that dislike a call but do well when they get one.
      return raising.map((value, cls) => {
        const place = places[cls] / plan.raise;
        return value + unit * (place < 0.25 ? -0.5 : place < 1 ? 0.02 : -0.3);
      });
    }
    const off = Math.abs(Math.log(action.to / usual)) ** 1.5;
    return raising.map((value) => value - 0.3 * unit * off);
  };

  const quietMoves = [options.fold, options.check, options.call].filter((a) => a !== null);
  const canJustCall = !plan.raiseOrFold || sizes.length === 0;
  const usualMoves = quietMoves.filter((a) => (a.kind === 'fold' ? toCall > 0 : a.kind === 'check' || canJustCall));
  const actions = withExtra([...usualMoves, ...sizes], extra, raise?.max ?? 0);
  const { lose, win } = stakesOf(state, seat);
  const values = actions.map((action) => fromGrid(valueOf(action).map((value) => clamp(value, -lose, win))));
  const mix = mixOf(values, 0.06 * unit);
  const analysis: Analysis = {
    seat,
    ...facts,
    options: actions.map((action, i) => ({
      action,
      allIn: isAllIn(state, options, action),
      ev: values[i],
      freq: mix[i],
      answers: isAggressive(action) ? lazy(() => preflopAnswers(moment, analysis, action)) : null,
    })),
  };
  return analysis;
}

/** Asks everybody who still has to answer a raise, each as if all before them had folded. */
function preflopAnswers(moment: Moment, analysis: Analysis, raise: Action, people: People = balancedPeople(moment)): Answer[] {
  const after = advance(moment, analysis, raise);
  const answers = new Map<number, Answer>(
    rivalsOf(after.state, analysis.seat).map((i) => [i, { range: people.ranges[i], stays: people.ranges[i], raises: 0 }]),
  );
  let { state } = after;
  while (state.toAct >= 0 && state.toAct !== analysis.seat && state.street === 0) {
    const range = people.ranges[state.toAct];
    const { options } = analyse({ state, ranges: after.ranges }, null);
    const fold = options.findIndex((o) => o.action.kind === 'fold');
    if (fold < 0) break;
    const freq = leaning(options, people.leanAt(state.toAct, state), state);
    answers.set(state.toAct, {
      range,
      stays: range.map((weight, combo) => weight * (1 - freq[fold][combo])),
      raises: sum(freq.filter((_, i) => isAggressive(options[i].action)).map((often) => averageOver(range, often))),
    });
    state = act(state, options[fold].action);
  }
  return [...answers.values()];
}

/* ------------------------------------------------------------------ */
/* After the flop                                                      */
/* ------------------------------------------------------------------ */

const BET_SIZES = [[], [0.33, 0.75], [0.33, 0.75, 1.25], [0.33, 0.75, 1.5]];
const RAISE_SIZE = 0.6;
/** From this many pots downwards all-in is a normal bet. */
const JAM_POTS = 2;

/** How much later betting favours strong hands over weak ones, by street. */
const LATER_BETTING = [0, 0.3, 0.18, 0];
/** How much better a middling hand does when it acts last on the streets to come, in pots, and worse when it does not. */
const LATER_POSITION = 0.02;
/**
 * What betting costs a hand that is neither strong nor weak, for a raise and for
 * each further opponent: better hands call, somebody may raise, and bluffs of the
 * others end.
 */
const RAISE_COST = 0.9;
const CROWD_COST = 0.4;
/** Bluffs per value bet compared with the river: most bluffs on early streets can still improve. */
const EARLY_BLUFFS = [0, 2.1, 1.5, 1];
/**
 * How much the size of a bet matters, by street. As long as cards are to come, a
 * hand wins about the same with every sensible size. That is why good players mix
 * sizes, and why a small bet does not give away a weak hand.
 */
const SIZE_MATTERS = [0, 0.1, 0.2, 1];
/** Options that differ by less than about this share of the pot are mixed. */
const MIXED = 0.006;

/** What follows from a bet and the answers to it. */
interface Bet {
  readonly added: Cents;
  readonly answers: readonly Answer[];
  /** Value once somebody calls. */
  readonly called: ByCombo;
  /** Chance that everybody folds. */
  readonly everybody: ByCombo;
  /** From 0 for a value bet to 1 for a bluff. */
  readonly bluff: ByCombo;
  /** Share of bluffs that leaves the callers with nothing to gain. */
  readonly bluffShare: number;
  readonly ev: ByCombo;
}

/** A bet of one size, for any answers. */
interface Size {
  /** How the others answer if a bluff with nothing may win this share of the pot. */
  readonly answers: (bluffWins: number) => Answer[];
  readonly result: (answers: readonly Answer[]) => Bet;
}

function postflopBets(state: HandState): Action[] {
  const facts = betFacts(state);
  if (!facts) return [];
  const { currentBet, max } = facts;
  const kind = currentBet === 0 ? 'bet' : 'raise';
  const shares = currentBet === 0 ? BET_SIZES[state.street] : [RAISE_SIZE];
  const sizes = shares.map((share) => raiseTo(facts, share)).filter((to) => to < 0.7 * max);
  if (sizes.length === 0 || max <= currentBet + JAM_POTS * (facts.pot + facts.toCall)) sizes.push(max);
  return [...new Set(sizes)].map((to) => ({ kind, to }));
}

function analysePostflop(moment: Moment, options: Legal, extra: Action | null): Analysis {
  const { state, ranges } = moment;
  const { board, players, pot, street } = state;
  const { seat, toCall, raise } = options;
  const me = players[seat];
  const own = ranges[seat];
  const rivals = rivalsOf(state, seat);
  const facts = chances(moment, seat);
  const equity = facts.equity();
  const possible = allHands(board);

  const isLast = rivals.every((i) => actsAfter(state, seat, i));
  const { lose } = stakesOf(state, seat);
  /**
   * How much the betting that follows matters once `added` more chips of the
   * player lie in a pot of this size: fully from one pot behind, not at all when
   * everything is in.
   */
  const depthAfter = (added: Cents, potThen: Cents): number => clamp((lose - added) / potThen, 0, 1);
  /** Share of the pot a hand is worth when the betting goes on at this depth on later streets. */
  const worth = (chance: number, depth: number): number => {
    if (street === 3) return chance;
    const position = 4 * chance * (1 - chance) * (isLast ? LATER_POSITION : -LATER_POSITION);
    return chance + depth * (2 * LATER_BETTING[street] * Math.min(chance, 0.5) * (chance - 0.5) + position);
  };
  const byCombo = (value: (combo: number) => number): ByCombo =>
    possible.map((isPossible, combo) => (isPossible ? value(combo) : 0));

  const leader = aggressorOn(state, street - 1);
  // Whoever bet last on the previous street usually goes on. Checking to them costs little, and strong hands gain by it.
  const canWait = leader >= 0 && leader !== seat && !players[leader].folded && actsAfter(state, leader, seat) && toCall === 0;
  const waiting = (chance: number): number => (canWait ? 0.08 + 0.8 * Math.max(0, chance - 0.5) : 0);
  const checking = (): ByCombo => {
    const depth = depthAfter(0, pot);
    return byCombo((c) => pot * (worth(equity[c], depth) + depth * waiting(equity[c])));
  };
  const calling = (): ByCombo => {
    const potThen = potWith(state, seat, toCall);
    const depth = depthAfter(toCall, potThen);
    const value = byCombo((c) => worth(equity[c], depth) * potThen - toCall);
    const bet = facedBet(state);
    if (depth === 0 || street === 3 || !bet) return value;
    // What later streets add is an estimate. It has to be such that the last hand that still calls gains nothing.
    const last = quantile(own, value, foldingTo(bet.added, bet.pot, bet.canFold));
    const most = 0.15 * depth * pot;
    return byCombo((c) => value[c] - clamp(last, -most, most));
  };

  const answering = (action: Action) => (bluffWins: number): Answer[] => {
    const folding = foldingTo(action.to - me.bet, pot, rivals.filter((i) => players[i].stack > 0).length, bluffWins);
    return rivals.map((i) =>
      players[i].stack > 0
        ? answerTo(ranges[i], facts.strength(), folding, action.to === raise?.max)
        : { range: ranges[i], stays: ranges[i], raises: 0 },
    );
  };
  const betting = (action: Action) => (answers: readonly Answer[]): Bet => {
    const added = action.to - me.bet;
    const costs = rivals.map((i) => Math.min(action.to, players[i].bet + players[i].stack) - players[i].bet);
    const each = answers.map(({ range, stays }) => {
      const [whole, staying] = [massAgainst(range), massAgainst(stays)];
      return byCombo((c) => (whole[c] > 0 ? clamp(1 - staying[c] / whole[c], 0, 1) : 0));
    });
    const met = runoutsOn(board).shares(answers.map(({ stays }, n) => ({ range: stays, folds: each[n] })));
    const everybody = byCombo((c) => each.reduce((all, folds) => all * folds[c], 1));
    const chance = byCombo((c) => (everybody[c] < 0.999 ? clamp((met[c] - everybody[c]) / (1 - everybody[c]), 0, 1) : equity[c]));
    const middling = (action.kind === 'raise' ? RAISE_COST : 0) + CROWD_COST * (rivals.length - 1);
    const called = byCombo((c) => {
      const callers = sum(each.map((folds, n) => (1 - folds[c]) * costs[n])) / Math.max(0.001, 1 - everybody[c]);
      const potThen = pot + added + callers;
      const depth = depthAfter(added, potThen);
      return (worth(chance[c], depth) - depth * middling * chance[c] * (1 - chance[c])) * potThen - added;
    });
    const cost = Math.max(...costs);
    // On the river a hand is a bluff as far as it loses to those who are just about to call. Before that it can still
    // improve, so only the likely result counts.
    const undecided = street < 3 ? [] : answers.map(hesitating).filter((range) => massOf(range) > 0);
    const beaten = undecided.map((range) => runoutsOn(board).shares([{ range }]));
    const bluff = byCombo((c) =>
      beaten.length > 0 ? 1 - sum(beaten.map((shares) => shares[c])) / beaten.length : chance[c] < 0.5 ? 1 : 0,
    );
    return {
      added,
      answers,
      called,
      everybody,
      bluff,
      bluffShare: Math.min(0.7, (EARLY_BLUFFS[street] * cost) / (pot + added + cost)),
      ev: byCombo((c) => everybody[c] * pot + (1 - everybody[c]) * called[c]),
    };
  };

  const quietMoves = [options.fold, options.check, options.call].filter((a) => a !== null);
  const usualMoves = quietMoves.filter((a) => a.kind !== 'fold' || toCall > 0);
  const actions = withExtra([...usualMoves, ...postflopBets(state)], extra, raise?.max ?? 0);
  const quiet = actions
    .filter((a) => !isAggressive(a))
    .map((a) => (a.kind === 'fold' ? new Float32Array(COMBO_COUNT) : a.kind === 'check' ? checking() : calling()));
  const sizes = actions.filter(isAggressive).map((action) => ({ answers: answering(action), result: betting(action) }));
  const bets = balanceBluffs(sizes, quiet, own, state);
  const values = [...quiet, ...evenSizes(bets.map((bet) => bet.ev), SIZE_MATTERS[street])];
  const mix = mixOf(values, MIXED * pot);
  return {
    seat,
    ...facts,
    options: actions.map((action, i) => ({
      action,
      allIn: isAllIn(state, options, action),
      ev: values[i],
      freq: mix[i],
      answers: isAggressive(action) ? () => bets[i - quiet.length].answers : null,
    })),
  };
}

/** The value that this share of a range stays below. */
function quantile(range: Range, values: ByCombo, share: number): number {
  const order = Array.from(COMBOS.keys()).filter((combo) => range[combo] > 0);
  order.sort((a, b) => values[a] - values[b]);
  let left = share * massOf(range);
  return values[order.find((combo) => (left -= range[combo]) <= 0) ?? order[order.length - 1]];
}

/** Hands this close to the last one that stays, in win chance, do sometimes one and sometimes the other. */
const SOFT_EDGE = 0.02;

/** An opponent who gives up this share of a range, weakest hands first and with a soft edge. */
function answerTo(range: Range, strength: ByCombo, folding: number, isLastBet: boolean): Answer {
  const mass = massOf(range);
  const staying = (limit: number): Range =>
    range.map((weight, combo) => weight && weight / (1 + Math.exp((limit - strength[combo]) / SOFT_EDGE)));
  let [low, high] = [-0.2, 1.2];
  while (high - low > 0.001) {
    const limit = (low + high) / 2;
    if (massOf(staying(limit)) > (1 - folding) * mass) low = limit;
    else high = limit;
  }
  const stays = staying(low);
  const raises = isLastBet ? 0 : averageOver(range, strength.map((x) => (x >= 0.8 ? 0.5 : 0)));
  return { range, stays, raises: Math.min(raises, massOf(stays) / (mass || 1)) };
}

/** The hands that fold about as often as they call. */
const hesitating = ({ range, stays }: Answer): Range =>
  range.map((weight, combo) => weight && stays[combo] * (1 - stays[combo] / weight));

/** Moves the values of all sizes towards the best one. 1 leaves them as they are. */
function evenSizes(values: readonly ByCombo[], matters: number): ByCombo[] {
  const best = new Float32Array(COMBO_COUNT).fill(-Infinity);
  for (const value of values) for (let combo = 0; combo < COMBO_COUNT; combo++) best[combo] = Math.max(best[combo], value[combo]);
  return values.map((value) => value.map((x, combo) => best[combo] - matters * (best[combo] - x)));
}

/** The same calls, only a little rarer or more frequent, so that the chance that everybody folds changes by this much. */
function withMoreFolds(answers: readonly Answer[], change: number): Answer[] {
  const folds = answers.map(({ range, stays }) => 1 - massOf(stays) / (massOf(range) || 1));
  const everybody = folds.reduce((a, b) => a * b, 1);
  if (everybody < 0.01) return [...answers];
  const factor = Math.max(0, 1 + change / everybody) ** (1 / answers.length);
  return answers.map(({ range, stays, raises }, i) => {
    const calls = 1 - Math.min(0.98, folds[i] * factor);
    const more = calls / (1 - folds[i]);
    return { range, stays: stays.map((weight, combo) => Math.min(range[combo], weight * more)), raises: Math.min(raises, calls) };
  });
}

/**
 * If the others folded too often, every bluff would be a good one. This finds what
 * a bluff can win so that bluffs and value bets come in the right proportion.
 */
function balanceBluffs(
  sizes: readonly Size[],
  quiet: readonly ByCombo[],
  own: Range,
  { pot, street }: HandState,
): Bet[] {
  let bets = sizes.map(({ answers, result }) => result(answers(0)));

  /** For each size: how often it is used, and how far its share of bluffs is above the right one. */
  const check = (shifts: readonly number[]): { readonly used: number; readonly tooMany: number }[] => {
    const values = bets.map(({ added, called, everybody }, i) =>
      called.map((value, combo) => {
        const folds = clamp(everybody[combo] + (shifts[i] * pot) / (added + pot), 0, 1);
        return folds * pot + (1 - folds) * value;
      }),
    );
    const mix = mixOf([...quiet, ...evenSizes(values, SIZE_MATTERS[street])], MIXED * pot).slice(quiet.length);
    return bets.map(({ bluff, bluffShare }, i) => {
      const used = averageOver(own, mix[i]);
      const bluffs = averageOver(own, mix[i].map((freq, combo) => freq * bluff[combo]));
      return { used, tooMany: used > 0 ? bluffs / used - bluffShare : 0 };
    });
  };

  /** The missing gain of a bluff, first for all sizes together and then for each one. */
  const search = (first: number): number[] => {
    let common = 0;
    for (let step = first; step > 0.003; step *= 0.7) {
      const excess = sum(check(sizes.map(() => common)).map(({ used, tooMany }) => used * tooMany));
      if (Math.abs(excess) < 0.005) break;
      common += excess > 0 ? -step : step;
    }
    const shifts = sizes.map(() => common);
    for (let round = 0; round < 12; round++) check(shifts).forEach(({ tooMany }, i) => (shifts[i] -= 0.03 * tooMany));
    return shifts;
  };

  const bluffWins = sizes.map(() => 0);
  for (const first of [0.1, 0.03]) {
    search(first).forEach((shift, i) => (bluffWins[i] += shift));
    bets = sizes.map(({ answers, result }, i) => result(answers(bluffWins[i])));
  }
  if (street < 3) return bets;
  // Other folds also mean other callers, so the result is a little different from what the search expected. On the river
  // that decides whether calling is right, and this last step hits it exactly.
  const shifts = search(0.03);
  return bets.map(({ added, answers }, i) => sizes[i].result(withMoreFolds(answers, (shifts[i] * pot) / (added + pot))));
}

/* ------------------------------------------------------------------ */
/* Analysis of any decision                                            */
/* ------------------------------------------------------------------ */

/** Adds what really happened to the usual options, in place of a size that is nearly the same. */
function withExtra(menu: readonly Action[], extra: Action | null, max: Cents): Action[] {
  if (!extra || menu.some((a) => isSame(a, extra))) return [...menu];
  const isNear = (a: Action): boolean =>
    isAggressive(extra) && isAggressive(a) && a.to < max && extra.to < max && Math.abs(Math.log(a.to / extra.to)) < 0.26;
  return [...menu.filter((a) => !isNear(a)), extra].sort((a, b) => a.to - b.to);
}

/** The player has nothing left afterwards, or nobody has anything left to call with. */
function isAllIn({ players }: HandState, { seat, raise, toCall }: Legal, { kind, to }: Action): boolean {
  if (kind === 'fold' || kind === 'check') return false;
  return kind === 'call' ? toCall === players[seat].stack : to === raise?.max;
}

/** `extra` is an action that has to be among the options even if balanced play never considers it. */
function analyse(moment: Moment, extra: Action | null): Analysis {
  const options = legal(moment.state);
  if (!options) throw new Error('Nobody has to act.');
  if (extra?.kind === 'fold' && options.check) {
    // Even a hand that is worth nothing is not given up while checking is free.
    const usual = analyse(moment, null);
    const never = new Float32Array(COMBO_COUNT);
    return { ...usual, options: [{ action: extra, allIn: false, ev: never, freq: never, answers: null }, ...usual.options] };
  }
  return moment.state.street === 0 ? analysePreflop(moment, options, extra) : analysePostflop(moment, options, extra);
}

const startOf = (config: HandConfig): Moment => ({ state: createHand(config), ranges: config.seats.map(() => EVERYTHING) });

/** However often a player does what hardly any hand does, the best guess never counts for less than this. */
const FAINTEST = 1e-3;
/** What every other possible hand keeps, compared with the best guess. */
const TRACE = 1e-7;

/** A range after an action that each hand takes this often. */
function narrowed(range: Range, likely: ByCombo): Range {
  const left = range.map((weight, combo) => weight * Math.max(0.002, likely[combo]));
  const most = left.reduce((a, b) => Math.max(a, b), 0);
  const scale = Math.max(1, FAINTEST / most);
  return left.map((weight, combo) => range[combo] && scale * Math.max(weight, TRACE * most));
}

/** The next moment: the action tells everybody something about the hand of the player who acted. */
function advance({ state, ranges }: Moment, analysis: Analysis, action: Action): Moment {
  const option = optionFor(analysis, action);
  if (!option) throw new Error('The action is not part of the analysis.');
  const { seat, options } = analysis;
  const next = act(state, action);
  const isKnown = averageOver(ranges[seat], option.freq) > 0.01;
  const likely = isKnown
    ? option.freq
    : // Balanced play never does this. The hands that lose least by it are the best guess.
      option.ev.map((ev, combo) => Math.exp((ev - Math.max(...options.map((o) => o.ev[combo]))) / (0.1 * state.pot)));
  const after = ranges.map((range, i) => (i === seat ? narrowed(range, likely) : range));
  const fresh = next.board.slice(state.board.length);
  return { state: next, ranges: fresh.length > 0 ? after.map((range) => remaining(range, fresh)) : after };
}

/* ------------------------------------------------------------------ */
/* Facts about one decision                                            */
/* ------------------------------------------------------------------ */

/** What follows a bet. */
type Response = NonNullable<OptionFacts['response']>;

function responseTo(state: HandState, answers: readonly Answer[], combo: number): Response {
  const runouts = runoutsOn(state.board);
  const hole = COMBOS[combo];
  const each = answers.map(({ range, stays }) => {
    const mass = massWithout(range, hole);
    return mass > 0 ? 1 - massWithout(stays, hole) / mass : 0;
  });
  const meetings = answers.map(({ stays }, i) => ({ range: stays, folds: new Float32Array(COMBO_COUNT).fill(each[i]) }));
  const fold = each.reduce((all, x) => all * x, 1);
  // Where nobody ever calls, the question what happens then has no answer. The next best one is the whole range.
  const equityWhenCalled =
    fold < 0.999
      ? clamp((runouts.shareOf(combo, meetings) - fold) / (1 - fold), 0, 1)
      : runouts.shareOf(combo, answers.map(({ range }) => ({ range })));
  const folded = answers.reduce(
    (all, { range, stays }) => all.map((weight, c) => weight + range[c] - stays[c]),
    new Float32Array(COMBO_COUNT),
  );
  return {
    fold,
    equityWhenCalled,
    equityWhenFolded: fold > 0 ? runouts.shareOf(combo, [{ range: folded }]) : equityWhenCalled,
    // `fold` leaves out hands that need the hero's cards and `raises` does not, so the two could add up to a bit too much.
    raise: Math.min(1 - fold, 1 - answers.reduce((nobody, { raises }) => nobody * (1 - raises), 1)),
  };
}

const NOISE: Readonly<Record<Tier, number>> = { solver: 0.002, multiway: 0.008, estimate: 0.015, none: 0 };

/** `event` is where the action stands in the list, `chosen` which option it was. */
type Place = Pick<DecisionFacts, 'index' | 'event' | 'chosen'>;

/** Everything about a decision of the hero. */
function factsOf(
  { state, ranges }: Moment,
  analysis: Analysis,
  place: Place,
  isOffPolicy: (seat: number) => boolean,
): DecisionFacts {
  const { board, config, pot, street } = state;
  const combo = comboIndex(...config.seats[HERO].hole);
  const rivals = rivalsOf(state, HERO);
  const tier: Tier = spotOf(state) === 'vs-limp' ? 'estimate' : rivals.length === 1 ? 'solver' : 'multiway';
  const runouts = runoutsOn(board);
  const equity = analysis.equity();
  const own = ranges[HERO];
  const versus = (seat: number): number =>
    rivals.includes(seat) ? runouts.shareOf(combo, [{ range: remaining(ranges[seat], COMBOS[combo]) }]) : 0;
  return decisionFacts(
    state,
    {
      tier,
      options: analysis.options.map(({ action, ev, freq, answers }) => ({
        action,
        freq: freq[combo],
        ev: ev[combo],
        noise: action.kind === 'fold' ? 0 : NOISE[tier] * pot,
        rangeFreq: averageOver(own, freq),
        response: answers && responseTo(state, answers(), combo),
        strategy: freq,
      })),
      equity: equity[combo],
      rangeEquity: averageOver(own, equity),
      ranges,
      // An opponent has to beat everybody else too, not just the hero.
      equitiesOf: (seat) => (seat === HERO ? equity : sharesAgainst(runouts, rivalsOf(state, seat).map((i) => ranges[i]))),
      versus: street === 0 ? ranges.map((_, seat) => versus(seat)) : [],
    },
    place,
    isOffPolicy,
  );
}

/* ------------------------------------------------------------------ */
/* The whole hand in hindsight                                         */
/* ------------------------------------------------------------------ */

interface Step {
  readonly before: Moment;
  readonly analysis: Analysis;
  readonly action: Action;
  /** Index of the action in the list of events. */
  readonly event: number;
}

/** A hand as far as it has been played. */
interface Trail {
  readonly steps: readonly Step[];
  readonly last: Moment;
}

/**
 * One point per street the hero was part of. Each street is measured with the
 * ranges at its start, so that a change shows what the cards did. Before the flop
 * those would be all hands, so there it is measured against the players who were
 * left after the betting, or at the last moment before the hero was alone or out.
 */
function luckOf({ steps, last }: Trail): LuckPoint[] {
  const { config, events } = last.state;
  const moments = [...steps.map((step) => step.before), last];
  const isContested = ({ state }: Moment): boolean => !state.players[HERO].folded && rivalsOf(state, HERO).length > 0;
  const pointAt = (street: Street, moment: Moment | undefined, pot: Cents): LuckPoint[] => {
    if (!moment || !isContested(moment)) return [];
    const board = config.runout.slice(0, street === 0 ? 0 : street + 2);
    const rivals = rivalsOf(moment.state, HERO);
    const opponents = rivals.map((i) => ({ range: remaining(moment.ranges[i], board) }));
    const holes = [HERO, ...rivals].map((i) => config.seats[i].hole);
    const isKnown = !rivals.some((i) => config.hidden?.includes(i));
    return [
      {
        street,
        board,
        vsRange: runoutsOn(board).shareOf(comboIndex(...holes[0]), opponents),
        vsCards: isKnown ? equities(holes, board, 12_000)[0].equity : null,
        pot,
      },
    ];
  };
  const afterPreflop = moments.find((m) => m.state.street > 0 && isContested(m)) ?? moments.findLast(isContested);
  const blinds = viewAt(config, events, events.findLastIndex((e) => e.t === 'post') + 1).pot;
  return [
    ...pointAt(0, afterPreflop, blinds),
    ...events.flatMap((e, i) => {
      if (e.t !== 'street') return [];
      // In a run-out there are no decisions left, so the ranges stay what they were at the end.
      const start = moments.find((m) => m.state.street === e.street) ?? last;
      return pointAt(e.street, start, viewAt(config, events, i + 1).pot);
    }),
  ];
}

/* ------------------------------------------------------------------ */
/* Habits: other styles, and what adaptive bots notice                 */
/* ------------------------------------------------------------------ */

/** What a player acts as if they received for folding, for checking or calling, and for betting or raising. */
type Lean = readonly [fold: number, passive: number, aggressive: number];

interface Habits {
  /** In big blinds: before anybody has raised, and after. */
  readonly open: Lean;
  readonly facing: Lean;
  /** In pots. */
  readonly postflop: Lean;
}

const HABITS: Readonly<Partial<Record<BotStyle, Habits>>> = {
  tag: { open: [0.25, 0, 0], facing: [0.35, 0, -0.05], postflop: [0.03, 0, 0.02] },
  lag: { open: [-0.45, 0, 0.35], facing: [-0.4, 0, 0.45], postflop: [-0.05, 0, 0.05] },
  nit: { open: [0.9, 0, 0], facing: [1.4, 0, -0.5], postflop: [0.25, 0.05, -0.12] },
  station: { open: [-0.5, 0.35, -0.5], facing: [-0.15, 0.95, -0.5], postflop: [-0.05, 0.25, -0.2] },
  maniac: { open: [-0.7, -0.3, 0.6], facing: [-0.9, -0.1, 1.1], postflop: [-0.12, 0.03, 0.12] },
};

const NO_LEAN: Lean = [0, 0, 0];

/** How a player of this style leans at this point. */
function leanOf(style: SeatProfile['style'], state: HandState): Lean {
  const habits = style === 'human' ? undefined : HABITS[style];
  if (!habits) return NO_LEAN;
  if (state.street > 0) return habits.postflop;
  return preflopLine(state).raises === 0 ? habits.open : habits.facing;
}

/** Who the others are: what each of them can hold, and how they lean at any point. By seat. */
interface People {
  readonly ranges: readonly Range[];
  readonly leanAt: (seat: number, state: HandState) => Lean;
}

const balancedPeople = ({ ranges }: Moment): People => ({ ranges, leanAt: () => NO_LEAN });

const TENDENCY_KEYS: readonly TendencyKey[] = [
  'pre.enter', 'pre.raise', 'pre.threebet', 'pre.foldToThreebet',
  'flop.bet', 'flop.fold', 'flop.raise', 'turn.bet', 'turn.fold', 'turn.raise', 'river.bet', 'river.fold', 'river.raise',
];
const STREET_NAMES = ['pre', 'flop', 'turn', 'river'] as const;

/** Chances of one kind: how many, how many were taken, and how many balanced play would have taken. */
interface Count {
  readonly chances: number;
  readonly taken: number;
  readonly expected: number;
  readonly variance: number;
}

/** What has been seen of one player. */
type Notes = Partial<Record<TendencyKey, Count>>;

/** So many chances count as "plays like everybody else" until there is evidence. */
const PRIOR = 20;
/** The largest difference from balanced play that is believed. */
const LARGEST_SHIFT = 0.25;
/** What the best answer to such a difference is worth, in big blinds before the flop and in pots after it. */
const ANSWER_WORTH = { preflop: 0.6, postflop: 0.3 };

/** How far a player is thought to be from balanced play, negative for too rarely, and how strongly to use it. */
function shiftOf({ chances, taken, expected, variance }: Count): { readonly shift: number; readonly lean: number } {
  const surprise = Math.abs(taken - expected) / Math.sqrt(variance + 0.5);
  const trust = clamp((surprise - 1) / 1.2, 0, 1);
  const shift = clamp((taken - expected) / (chances + PRIOR), -LARGEST_SHIFT, LARGEST_SHIFT);
  return { shift, lean: (Math.abs(shift) / LARGEST_SHIFT) * trust };
}

/** What matters about an opponent now: how they bet if the last bet is theirs, otherwise how they answer one. */
function relevantHabits(state: HandState, rival: number): TendencyKey[] {
  const street = STREET_NAMES[state.street];
  if (street === 'pre') {
    const { raises, raiser } = preflopLine(state);
    if (raises === 0) return ['pre.enter'];
    if (raiser !== rival) return [];
    return raises === 1 ? ['pre.raise', 'pre.foldToThreebet'] : ['pre.threebet'];
  }
  if (facedBet(state)?.seat !== rival) return [`${street}.fold`];
  return [spotOf(state) === 'vs-raise' ? `${street}.raise` : `${street}.bet`];
}

/** The best answer to a habit: bluff those who fold, call those who bet too much, avoid those who only bet good hands. */
function answerToHabit(key: TendencyKey, shift: number): Lean {
  const isOften = shift > 0;
  if (key.endsWith('fold') || key === 'pre.foldToThreebet') return isOften ? [0, 0, 1] : [0, 0.3, -0.5];
  if (key === 'pre.enter') return isOften ? [0, 0, 0.5] : [0, 0, 1];
  return isOften ? [-0.5, 0.7, 0.2] : [1, 0, 0];
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === 'object' && value !== null;

/** Reads what `exportMemory` wrote. */
function readMemory(json: string): Map<string, Notes> {
  const saved: unknown = JSON.parse(json);
  if (!isRecord(saved) || saved.version !== 1 || !isRecord(saved.players)) throw new Error('This is not a saved memory.');
  return new Map(
    Object.entries(saved.players).map(([id, player]) => {
      const notes: Notes = {};
      for (const key of TENDENCY_KEYS) {
        const count = isRecord(player) ? player[key] : undefined;
        if (count === undefined) continue;
        if (!isCount(count)) throw new Error(`The saved memory of "${id}" is damaged.`);
        notes[key] = count;
      }
      return [id, notes];
    }),
  );
}

function isCount(value: unknown): value is Count {
  if (!isRecord(value)) return false;
  return [value.chances, value.taken, value.expected, value.variance].every((x) => typeof x === 'number' && x >= 0 && x < Infinity);
}

/** What a player has to choose from, as far as habits care. */
type Choice = Pick<Option, 'action' | 'ev' | 'freq'>;

/** Close decisions tip over first and clear ones hardly change, which is how people stray from balanced play. */
function tilt(options: readonly Choice[], combo: number, lean: Lean, { street, config, pot }: HandState): number[] {
  const [unit, temperature] = street === 0 ? [config.bb, 0.15 * config.bb] : [pot, 0.05 * pot];
  const best = Math.max(...options.map((o) => o.ev[combo]));
  const parts = options.map(({ action, ev, freq }) => {
    const bonus = lean[action.kind === 'fold' ? 0 : isAggressive(action) ? 2 : 1] * unit;
    return (0.95 * freq[combo] + 0.05 / options.length) * Math.exp((ev[combo] - best + bonus) / temperature);
  });
  return cleaned(parts);
}

/** What somebody who leans like this does with every hand, by option. */
function leaning(options: readonly Choice[], lean: Lean, state: HandState): readonly ByCombo[] {
  if (lean.every((x) => x === 0)) return options.map((o) => o.freq);
  const freq = options.map(() => new Float32Array(COMBO_COUNT));
  for (let combo = 0; combo < COMBO_COUNT; combo++) tilt(options, combo, lean, state).forEach((x, i) => (freq[i][combo] = x));
  return freq;
}

/** Drops what is rarer than `LIVE` and makes the rest add up to 1. */
function cleaned(parts: readonly number[]): number[] {
  const all = sum(parts);
  const kept = parts.map((x) => (x / all < LIVE ? 0 : x));
  return kept.map((x) => x / sum(kept));
}

/** A fixed number from a text, so that the same spot always gets the same dice. */
const seedOf = (text: string): number =>
  [...text].reduce((hash, letter) => Math.imul(hash ^ letter.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);

/* ------------------------------------------------------------------ */
/* What earns most once habits are no secret                           */
/* ------------------------------------------------------------------ */

/** What a player of this style can hold after everything they did. */
function rangeOf(steps: readonly Step[], seat: number, style: BotStyle, board: readonly Card[]): Range {
  const range = steps
    .filter(({ analysis }) => analysis.seat === seat)
    .reduce((left, { before: { state }, analysis: { options }, action }) => {
      const freq = leaning(options, leanOf(style, state), state);
      return narrowed(left, freq[options.findIndex((o) => isSame(o.action, action))]);
    }, EVERYTHING);
  return remaining(range, board);
}

/** Staying with the best hand of all is worth at least this many pots. Even those who love to fold do not give it up. */
const BEST_HAND = 0.5;

/**
 * The question a bet asks, as a decision of its own: to fold or to stay. What
 * staying is worth follows from how far a hand is from the last one that does.
 */
function questionTo({ range, stays }: Answer, potThen: Cents): readonly Choice[] {
  const often = range.map((weight, combo) => (weight > 0 ? clamp(stays[combo] / weight, 1e-6, 1 - 1e-6) : 0.5));
  const lead = often.map((x) => SOFT_EDGE * Math.log(x / (1 - x)));
  const stretch = Math.max(1, BEST_HAND / lead.reduce((most, x) => Math.max(most, x), 0));
  return [
    { action: { kind: 'fold', to: 0 }, ev: new Float32Array(COMBO_COUNT), freq: often.map((x) => 1 - x) },
    { action: { kind: 'call', to: 0 }, ev: lead.map((x) => (x > 0 ? stretch : 1) * x * potThen), freq: often },
  ];
}

/** How the people at the table answer a bet of the hero. */
function answersOf(moment: Moment, analysis: Analysis, { action, answers }: Option, people: People): readonly Answer[] {
  const { state } = moment;
  if (state.street === 0) return preflopAnswers(moment, analysis, action, people);
  const added = action.to - state.players[HERO].bet;
  const asked: HandState = { ...state, pot: state.pot + added };
  const rivals = rivalsOf(state, HERO);
  return (answers?.() ?? []).map((usual, i): Answer => {
    const range = people.ranges[rivals[i]];
    const lean = people.leanAt(rivals[i], asked);
    const [, staying] = leaning(questionTo(usual, asked.pot + added), lean, asked);
    const stays = range.map((weight, combo) => weight * staying[combo]);
    // Those who love to call keep a strong hand quiet, those who love to raise do not.
    const raises = usual.raises * clamp(1 + 4 * (lean[2] - lean[1]), 0, 2);
    return { range, stays, raises: Math.min(raises, massOf(stays) / (massOf(range) || 1)) };
  });
}

/**
 * The decision again, against people whose habits are known. What a call or a
 * check is worth changes with the win chance, what a bet is worth with the
 * answers to it. Everything else is taken over from balanced play.
 */
function readsOf(moment: Moment, steps: readonly Step[], analysis: Analysis, facts: DecisionFacts, players: ReadFacts['players']): ReadFacts {
  const { state } = moment;
  const { board, config, pot } = state;
  const { behind, toCall } = facts;
  const combo = comboIndex(...config.seats[HERO].hole);
  const styleOf = (seat: number): BotStyle => players.find((p) => p.seat === seat)?.style ?? 'gto';
  const people: People = {
    ranges: moment.ranges.map((range, seat) => (styleOf(seat) === 'gto' ? range : rangeOf(steps, seat, styleOf(seat), board))),
    leanAt: (seat, at) => leanOf(styleOf(seat), at),
  };
  const winsAgainst = (ranges: readonly Range[]): number =>
    runoutsOn(board).shareOf(combo, contenders(state, HERO).map((i) => ({ range: ranges[i] })));
  const equity = winsAgainst(people.ranges);
  const change = equity - winsAgainst(moment.ranges);
  // Whoever bets on their own pays off a strong hand that waits, and whoever never does lets it down.
  const keen = Math.max(...players.map(({ seat }) => people.leanAt(seat, state)[2]));
  const canWait = state.street > 0 && (state.street < 3 || behind > 0);
  const waiting = canWait ? keen * pot * clamp(2 * equity - 1, 0, 1) : 0;

  /** The average result of a bet that is shown down when it is called. */
  const plain = ({ fold, equityWhenCalled }: Response, added: Cents): number =>
    fold * pot + (1 - fold) * (equityWhenCalled * (pot + 2 * added - toCall) - added);

  const options = analysis.options.map((option, i): Omit<ReadFacts['options'][number], 'freq'> => {
    const { action } = option;
    const { ev, noise, response } = facts.options[i];
    if (action.kind === 'fold') return { ev: 0, noise: 0, response: null };
    if (action.kind === 'check') return { ev: Math.max(0, ev + change * pot + waiting), noise, response: null };
    if (action.kind === 'call') return { ev: Math.max(-toCall, ev + change * (pot + toCall)), noise, response: null };
    const added = action.to - state.players[HERO].bet;
    const answer = responseTo(state, answersOf(moment, analysis, option, people), combo);
    const usual = responseTo(state, option.answers?.() ?? [], combo);
    return { ev: ev + plain(answer, added) - plain(usual, added), noise, response: response && answer };
  });

  const isSensible = analysis.options.map(({ action }) => action.kind !== 'fold' || toCall > 0);
  const best = Math.max(...options.filter((_, i) => isSensible[i]).map(({ ev }) => ev));
  const freq = cleaned(options.map(({ ev }, i) => (isSensible[i] ? Math.exp((ev - best) / (MIXED * pot)) : 0)));
  return { players, options: options.map((option, i) => ({ ...option, freq: freq[i] })), equity };
}

/* ------------------------------------------------------------------ */
/* Charts                                                              */
/* ------------------------------------------------------------------ */

const CHART_DEPTHS = [20, 50, 100, 200];
const CHART_BB = 100;

function chartHand(players: number, depth: number): HandConfig {
  const deck = newDeck();
  const seats = Array.from({ length: players }, (_, i) => ({
    id: `${i}`,
    name: `${i}`,
    stack: Math.round(depth * CHART_BB),
    hole: [deck[2 * i], deck[2 * i + 1]] as const,
  }));
  const [a, b, c, d, e] = deck.slice(2 * players);
  return { id: 'chart', number: 1, button: 0, sb: CHART_BB / 2, bb: CHART_BB, chip: CHART_BB / 10, seats, runout: [a, b, c, d, e] };
}

const tokenOf = ({ action, allIn }: Option): 'f' | 'c' | 'r' | 'a' =>
  action.kind === 'fold' ? 'f' : !isAggressive(action) ? 'c' : allIn ? 'a' : 'r';

function chartOf(players: number, depth: number, line: string): ChartNode {
  if (!Number.isInteger(players) || players < MIN_PLAYERS || players > MAX_PLAYERS || !(depth >= 2))
    throw new Error(`There is no chart for ${players} players with ${depth} big blinds.`);
  let moment = startOf(chartHand(players, depth));
  // What gets here without the traces that `advance` keeps of hands balanced play has given up.
  const reach = moment.ranges.map(() => EVERYTHING.slice());
  for (const token of line) {
    const isPlayed = moment.state.toAct >= 0 && moment.state.street === 0;
    const analysis = isPlayed ? analyse(moment, null) : null;
    const option = analysis?.options.find((o) => tokenOf(o) === token);
    if (!analysis || !option) throw new Error(`There is no chart for the line "${line}" with ${players} players.`);
    const { seat } = analysis;
    reach[seat] = reach[seat].map((weight, combo) => weight * option.freq[combo]);
    moment = advance(moment, analysis, option.action);
  }
  const { state } = moment;
  const base = { players, depth, line };
  if (state.toAct < 0 || state.street > 0) {
    return { ...base, position: null, actions: [], freq: [], ev: [], reach: classCells.map(() => 0), total: [] };
  }
  const { seat, options } = analyse(moment, null);
  const grid = (values: ByCombo): number[] => toGrid(values, EVERYTHING);
  return {
    ...base,
    position: positionOf(state.config, seat),
    actions: options.map((option) => ({
      kind: option.action.kind,
      toBb: option.action.to / CHART_BB,
      allIn: option.allIn,
      token: tokenOf(option),
    })),
    freq: options.map(({ freq }) => grid(freq)),
    ev: options.map(({ ev }) => grid(ev).map((cents) => cents / CHART_BB)),
    reach: grid(reach[seat]),
    total: options.map(({ freq }) => averageOver(reach[seat], freq)),
  };
}

/* ------------------------------------------------------------------ */
/* The brain                                                           */
/* ------------------------------------------------------------------ */

const KEPT_HANDS = 4;

type Styles = ReadonlyMap<string, SeatProfile['style']>;

const stylesOf = (seats: readonly SeatProfile[]): Styles => new Map(seats.map(({ id, style }) => [id, style]));

export function createMockBrain({ delay = 0 }: MockOptions = {}): Brain {
  let styles: Styles = new Map();
  let memory = new Map<string, Notes>();
  let exploit = 1;
  /** By hand: how many of its actions have been noticed, so that a hand played again does not count twice. */
  const noticed = new Map<string, number>();
  const trails = new Map<string, Trail>();
  /** By hand: the latest request for a review, which replaces the one before. */
  const reviews = new Map<string, symbol>();
  const analyses = new WeakMap<Moment, Analysis>();

  const keyOf = ({ config }: HandState): string => JSON.stringify(config);

  const think = (): Promise<void> => (delay > 0 ? new Promise((done) => setTimeout(done, delay)) : Promise.resolve());

  function analysisOf(moment: Moment): Analysis {
    const analysis = analyses.get(moment) ?? analyse(moment, null);
    analyses.set(moment, analysis);
    return analysis;
  }

  /** Follows a hand from the start. What is known from an earlier call is used again. */
  function follow(state: HandState): Trail {
    const { config, events } = state;
    const key = keyOf(state);
    const known = trails.get(key) ?? { steps: [], last: startOf(config) };
    const played = events.flatMap((e, event) => (e.t === 'action' ? [{ action: e.action, event }] : []));
    let same = 0;
    while (same < known.steps.length && same < played.length && isSame(known.steps[same].action, played[same].action)) same++;
    const steps = known.steps.slice(0, same);
    let last = known.steps[same]?.before ?? known.last;
    for (const { action, event } of played.slice(same)) {
      const usual = analysisOf(last);
      const analysis = optionFor(usual, action) ? usual : analyse(last, action);
      steps.push({ before: last, analysis, action, event });
      last = advance(last, analysis, action);
    }
    const trail = { steps, last };
    trails.delete(key);
    trails.set(key, trail);
    for (const old of [...trails.keys()].slice(0, -KEPT_HANDS)) trails.delete(old);
    return trail;
  }

  const styleOf = (state: HandState, seat: number, people = styles): SeatProfile['style'] => people.get(state.config.seats[seat].id) ?? 'gto';
  const hasHabits = (style: SeatProfile['style']): boolean => style !== 'gto' && style !== 'adaptive';

  /** A decision of the hero after these steps, against balanced opponents and against the people who are really there. */
  function judged(moment: Moment, steps: readonly Step[], analysis: Analysis, place: Place, people = styles): DecisionFacts {
    const { state } = moment;
    const players = rivalsOf(state, HERO).flatMap((seat) => {
      const style = styleOf(state, seat, people);
      return style !== 'human' && hasHabits(style) ? [{ seat, style }] : [];
    });
    const facts = factsOf(moment, analysis, place, (seat) => players.some((p) => p.seat === seat));
    return players.length > 0 ? { ...facts, reads: readsOf(moment, steps, analysis, facts, players) } : facts;
  }

  function count(id: string, key: TendencyKey, isTaken: boolean, expected: number): void {
    const notes = memory.get(id) ?? {};
    const old = notes[key] ?? { chances: 0, taken: 0, expected: 0, variance: 0 };
    memory.set(id, {
      ...notes,
      [key]: {
        chances: old.chances + 1,
        taken: old.taken + (isTaken ? 1 : 0),
        expected: old.expected + expected,
        variance: old.variance + expected * (1 - expected),
      },
    });
  }

  /** Compares one action with what balanced play would have done in the same spot. */
  function notice({ before, analysis, action }: Step): void {
    const { state, ranges } = before;
    const { seat, options } = analysis;
    if (!hasHabits(styleOf(state, seat))) return;
    const { id } = state.config.seats[seat];
    const share = (isPart: (a: Action) => boolean): number =>
      sum(options.filter((o) => isPart(o.action)).map((o) => averageOver(ranges[seat], o.freq)));
    const isFold = (a: Action): boolean => a.kind === 'fold';
    const [folds, raises] = [share(isFold), share(isAggressive)];
    const isFacing = (legal(state)?.toCall ?? 0) > 0;
    const street = STREET_NAMES[state.street];
    if (street === 'pre') {
      if (!isFacing) return;
      const line = preflopLine(state);
      const isFirst = (state.ever & (1 << seat)) === 0;
      const opener = state.events.find((e) => e.t === 'action' && isAggressive(e.action));
      if (isFirst && line.raises <= 1) {
        count(id, 'pre.enter', !isFold(action), 1 - folds);
        count(id, line.raises === 0 ? 'pre.raise' : 'pre.threebet', isAggressive(action), raises);
      } else if (line.raises === 2 && opener?.t === 'action' && opener.seat === seat) {
        count(id, 'pre.foldToThreebet', isFold(action), folds);
      }
      return;
    }
    if (isFacing) {
      count(id, `${street}.fold`, isFold(action), folds);
      count(id, `${street}.raise`, isAggressive(action), raises);
    } else count(id, `${street}.bet`, isAggressive(action), raises);
  }

  /** The strongest habit of an opponent that matters now. */
  function mainHabit(state: HandState, seat: number): { key: TendencyKey; shift: number; strength: number } | null {
    const habits = rivalsOf(state, seat).flatMap((rival) => {
      const notes = memory.get(state.config.seats[rival].id) ?? {};
      return relevantHabits(state, rival).flatMap((key) => {
        const seen = notes[key];
        if (!seen) return [];
        const { shift, lean } = shiftOf(seen);
        return [{ key, shift, strength: lean * exploit }];
      });
    });
    const [strongest] = habits.sort((a, b) => b.strength - a.strength);
    return strongest && strongest.strength > 0.05 ? strongest : null;
  }

  function decision(state: HandState): BotDecision {
    const { last } = follow(state);
    const seat = state.toAct;
    const options = legal(state);
    if (!options) throw new Error('Nobody has to act.');
    const style = styleOf(state, seat);
    const isPreflop = state.street === 0;
    const own = leanOf(style, state);
    // People who like to see flops just call, which balanced play hardly ever does as the first one in.
    const isLimper = isPreflop && preflopLine(state).raises === 0 && own[1] > 0;
    const analysis = isLimper && options.call ? analyse(last, options.call) : analysisOf(last);
    const habit = style === 'adaptive' ? mainHabit(state, seat) : null;
    const combo = comboIndex(...state.config.seats[seat].hole);

    const worth = isPreflop ? ANSWER_WORTH.preflop : ANSWER_WORTH.postflop;
    const reaction = habit ? answerToHabit(habit.key, habit.shift).map((x) => x * habit.strength * worth) : NO_LEAN;
    const lean: Lean = [own[0] + reaction[0], own[1] + reaction[1], own[2] + reaction[2]];
    const freq = lean.some((x) => x !== 0)
      ? tilt(analysis.options, combo, lean, state)
      : cleaned(analysis.options.map((o) => o.freq[combo]));

    const mix = analysis.options.map(({ action }, i) => ({ action, freq: freq[i] })).filter((line) => line.freq > 0);
    let dice = seededRng(seedOf(`${state.config.id}/${state.events.length}/${seat}`)).unit();
    const drawn = mix.find((line) => (dice -= line.freq) < 0) ?? mix[mix.length - 1];
    return {
      action: drawn.action,
      mix,
      source: isPreflop ? 'chart' : 'solver',
      ms: delay,
      lean: habit && { key: habit.key, strength: habit.strength },
    };
  }

  const sync: Brain['sync'] = (state, seats, counts = true) => {
    styles = stylesOf(seats);
    const { steps } = follow(state);
    const hand = keyOf(state);
    const from = counts ? (noticed.get(hand) ?? 0) : Infinity;
    steps.slice(from).forEach(notice);
    noticed.set(hand, Math.max(from, steps.length));
  };

  return {
    async init(onStatus) {
      onStatus?.({ ready: false, progress: 0, error: null });
      await think();
      runoutsOn([]);
      onStatus?.({ ready: false, progress: 0.6, error: null });
      await think();
      onStatus?.({ ready: true, progress: 1, error: null });
    },

    sync,
    syncBots: sync,
    syncCoach(_state, seats) {
      styles = stylesOf(seats);
    },

    async decide(state) {
      await think();
      return decision(state);
    },

    async equity(holes, board) {
      return equities(holes, board);
    },

    async hint(state) {
      if (state.toAct !== HERO) throw new Error('It is not the turn of the hero.');
      await think();
      const { steps, last } = follow(state);
      const index = steps.filter(({ analysis }) => analysis.seat === HERO).length;
      return judged(last, steps, analysisOf(last), { index, event: state.events.length, chosen: -1 });
    },

    async review(state, onDecision, seats) {
      const people = seats && stylesOf(seats);
      const hand = keyOf(state);
      const request = Symbol();
      reviews.set(hand, request);
      const stopIfReplaced = (): void => {
        if (reviews.get(hand) !== request) throw new Error('Asked again.');
      };
      const trail = follow(state);
      const mine = trail.steps.filter(({ analysis }) => analysis.seat === HERO);
      const decisions: DecisionFacts[] = [];
      for (const [index, { before, analysis, action, event }] of mine.entries()) {
        await think();
        stopIfReplaced();
        const chosen = analysis.options.findIndex((o) => isSame(o.action, action));
        const facts = judged(before, trail.steps.slice(0, trail.steps.indexOf(mine[index])), analysis, { index, event, chosen }, people);
        decisions.push(facts);
        onDecision?.(facts, index + 1, mine.length);
      }
      stopIfReplaced();
      reviews.delete(hand);
      return { handId: state.config.id, decisions, luck: luckOf(trail), allInEv: allInValue(state, equities) };
    },

    async chartIndex() {
      const players = Array.from({ length: MAX_PLAYERS - MIN_PLAYERS + 1 }, (_, i) => MIN_PLAYERS + i);
      return { players, depths: CHART_DEPTHS };
    },

    async chart(players, depthBb, line) {
      return chartOf(players, depthBb, line);
    },

    async tendencies(id) {
      const notes = memory.get(id) ?? {};
      return TENDENCY_KEYS.map((key): Tendency => {
        const seen = notes[key];
        if (!seen) return { key, observed: 0, expected: 0, chances: 0, lean: 0 };
        const { chances: n, taken, expected } = seen;
        return { key, observed: taken / n, expected: expected / n, chances: n, lean: shiftOf(seen).lean * exploit };
      });
    },

    async exportMemory() {
      return JSON.stringify({ version: 1, players: Object.fromEntries(memory) });
    },

    async importMemory(json) {
      memory = readMemory(json);
    },

    setExploit(strength) {
      exploit = clamp(strength, 0, 1);
    },

    dispose() {
      trails.clear();
      noticed.clear();
      memory.clear();
    },
  };
}
