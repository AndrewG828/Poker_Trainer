/**
 * Turns what a solver knows about a decision (ranges, equities, strategies by
 * combination) into the facts the coach explains. No opinions here.
 *
 * Lists of 1326 numbers follow the order of `COMBOS`; lists of ranges follow
 * the seats of the table.
 */
import { COMBOS, newDeck, rankOf, suitOf } from '@/poker/cards';
import { holding, score } from '@/poker/evaluator';
import { allHands, averageOver, massOf, massWithout, toGrid } from '@/poker/ranges';
import { act, legal, positionOf, postflopOrder } from '@/poker/rules';
import type { Action, Card, Cents, HandState, Hole } from '@/poker/types';
import { viewAt } from '@/poker/view';
import type { DecisionFacts, HandFacts, OptionFacts, RangeClass, SpotKind, Tier, VillainFacts } from './types';

const HERO = 0;
const [FOUR, TEN, ACE] = [2, 8, 12];

type ByCombo = Float32Array;

/** What is known about a decision by combination. */
interface Knowledge {
  readonly tier: Tier;
  readonly options: readonly (Omit<OptionFacts, 'allIn'> & { readonly strategy: ByCombo })[];
  readonly equity: number;
  readonly rangeEquity: number;
  /** By seat: how much of every combination is still possible. */
  readonly ranges: readonly ByCombo[];
  /** Win chance of every combination a player can hold against the others. */
  readonly equitiesOf: (seat: number) => ByCombo;
  /** By seat, before the flop only: win chance of the hero's cards against that range alone. */
  readonly versus: readonly number[];
}

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const isAggressive = ({ kind }: Action): boolean => kind === 'bet' || kind === 'raise';

/* ------------------------------------------------------------------ */
/* The betting                                                         */
/* ------------------------------------------------------------------ */

export const rivalsOf = ({ players }: HandState, seat: number): number[] =>
  players.flatMap((p, i) => (i === seat || p.folded ? [] : [i]));

/** Raises so far before the flop, and the players who called since the last one (or limped). */
function preflopLine({ events }: HandState): { readonly raises: number; readonly callers: number } {
  let [raises, callers] = [0, 0];
  for (const e of events) {
    if (e.t !== 'action' || e.street > 0) continue;
    if (isAggressive(e.action)) [raises, callers] = [raises + 1, 0];
    else if (e.action.kind === 'call') callers++;
  }
  return { raises, callers };
}

export function spotOf(state: HandState): SpotKind {
  const { events, street, currentBet, players, toAct } = state;
  if (street === 0) {
    const { raises, callers } = preflopLine(state);
    if (raises === 0) return callers > 0 ? 'vs-limp' : 'open';
    if (raises === 1) return callers > 0 ? 'squeeze' : 'vs-open';
    return raises === 2 ? 'vs-3bet' : raises === 3 ? 'vs-4bet' : 'vs-5bet';
  }
  const actions = events.flatMap((e) => (e.t === 'action' && e.street === street ? [e.action] : []));
  if (currentBet === players[toAct].bet) return actions.length > 0 ? 'checked-to' : 'first-to-act';
  return actions.filter(isAggressive).length > 1 ? 'vs-raise' : 'vs-bet';
}

/**
 * Chips in the middle that a player can win. Of a bet larger than their stack
 * only the part they can match counts; the rest is a side pot or goes back.
 */
export function winnable({ players }: HandState, seat: number): Cents {
  const most = players[seat].total + players[seat].stack;
  return sum(players.map((p) => Math.min(p.total, most)));
}

/**
 * What a call puts at stake. Chips that nobody else has put in come back, as
 * when the big blind is all-in for less than the price of a call.
 */
function priceOf({ players }: HandState, seat: number, toCall: Cents): Cents {
  const { total } = players[seat];
  return Math.min(toCall, Math.max(...players.map((p) => p.total)) - total);
}

/**
 * The last bet or raise on this street: who made it and how large it was
 * compared with the pot before it, as far as the hero can match it.
 */
function facedBet({ config, events, players, street }: HandState): { readonly seat: number; readonly size: number } | null {
  const index = events.findLastIndex((e) => e.t === 'action' && e.street === street && isAggressive(e.action));
  const bet = events[index];
  if (bet?.t !== 'action') return null;
  const { pot, seats } = viewAt(config, events, index);
  const inFront = seats[bet.seat].bet;
  const highest = Math.max(...seats.map((s) => s.bet), street === 0 ? config.bb : 0);
  // Part of the chips only matched an earlier bet, the rest is the raise.
  const matched = highest - inFront;
  const to = Math.min(bet.action.to, players[HERO].bet + players[HERO].stack);
  return { seat: bet.seat, size: Math.max(0, to - highest) / (pot + matched) };
}

/** Seat of the last bet or raise on a street, or -1. */
export function aggressorOn({ events }: HandState, street: number): number {
  const last = events.findLast((e) => e.t === 'action' && e.street === street && isAggressive(e.action));
  return last?.t === 'action' ? last.seat : -1;
}

/** Everybody who gets to act on this street after the hero calls or checks. */
function playersBehind(before: HandState): number {
  const pass = (s: HandState): HandState => {
    const { check, call, fold } = legal(s) ?? {};
    const action = check ?? call ?? fold;
    return action ? act(s, action) : s;
  };
  let count = 0;
  for (let s = pass(before); s.toAct >= 0 && s.street === before.street; s = pass(s)) count++;
  return count;
}

/** The opponents a hand is measured against: before the flop only those who are in by choice, if there are any. */
export function contenders(state: HandState, seat: number): number[] {
  const rivals = rivalsOf(state, seat);
  if (state.street > 0) return rivals;
  const entered = rivals.filter((i) => (state.ever & (1 << i)) !== 0);
  return entered.length > 0 ? entered : rivals;
}

/* ------------------------------------------------------------------ */
/* Cards                                                               */
/* ------------------------------------------------------------------ */

/** 1 for each combination the hand is ahead of on this board, half for a tie. */
function aheadOf(hole: Hole, board: readonly Card[]): ByCombo {
  const mine = score([...hole, ...board]);
  const possible = allHands([...hole, ...board]);
  const cards = [0, 0, ...board];
  return possible.map((isPossible, combo) => {
    if (!isPossible) return 0;
    [cards[0], cards[1]] = COMBOS[combo];
    const theirs = score(cards);
    return mine > theirs ? 1 : mine === theirs ? 0.5 : 0;
  });
}

const RANGE_CLASSES: readonly RangeClass[] = [
  'straight-flush', 'quads', 'full-house', 'flush', 'straight', 'set', 'trips', 'two-pair', 'overpair', 'top-pair',
  'middle-pair', 'weak-pair', 'flush-draw', 'straight-draw', 'ace-high', 'nothing',
];

function rangeClassOf(hole: Hole, board: readonly Card[]): RangeClass {
  const { made, high, flushDraw, straightDraw } = holding(hole, board);
  if (made === 'low-pair' || made === 'bottom-pair' || made === 'underpair') return 'weak-pair';
  if (made !== 'high-card' && made !== 'board') return made;
  if (flushDraw) return 'flush-draw';
  if (straightDraw === 'open-ended' || straightDraw === 'double-gutshot') return 'straight-draw';
  return high === 12 ? 'ace-high' : 'nothing';
}

/** Ranks as bits. The ace stands at both ends, because it also counts as a one. */
const rankBits = (ranks: readonly number[]): number =>
  ranks.reduce((bits, rank) => bits | (2 << rank) | (rank === ACE ? 1 : 0), 0);

const STRAIGHTS: readonly number[] = Array.from({ length: 10 }, (_, low) => 0b11111 << low);

/** The hands people play for their straights: two ranks with at most one between them, from five-four up. */
const CONNECTED: readonly number[] = Array.from({ length: ACE + 1 }, (_, high) =>
  [high - 1, high - 2].filter((low) => low >= FOUR).map((low) => rankBits([low, high])),
).flat();

const countBits = (bits: number): number => (bits === 0 ? 0 : 1 + countBits(bits & (bits - 1)));

/**
 * Finds the cards that give a board a new face, the way a player sees it:
 * - three or more cards of one suit lie there;
 * - four cards lie within one straight, or at least two more of the connected hands have one;
 * - a ten or higher comes above everything on the board;
 * - the top card pairs, or any card where somebody can hold a straight or a flush that a full house beats.
 * Other pairs, and small cards over a small board, help hardly anybody. They are blanks.
 */
function changesBoard(board: readonly Card[]): (card: Card) => boolean {
  const ranks = board.map(rankOf);
  const top = Math.max(...ranks);
  const inSuit = (suit: number): number => board.filter((card) => suitOf(card) === suit).length;
  const inOneStraight = (bits: number): number => Math.max(...STRAIGHTS.map((straight) => countBits(bits & straight)));
  const straightHands = (bits: number): number => CONNECTED.filter((two) => inOneStraight(bits | two) === 5).length;
  const known = rankBits(ranks);
  const hands = straightHands(known);
  const canBeFilled = hands > 0 || [0, 1, 2, 3].some((suit) => inSuit(suit) >= 3);
  return (card) => {
    const rank = rankOf(card);
    if (inSuit(suitOf(card)) >= 2) return true;
    if (ranks.includes(rank)) return rank === top || canBeFilled;
    const bits = rankBits([...ranks, rank]);
    const isStraighter = (inOneStraight(known) < 4 && inOneStraight(bits) >= 4) || straightHands(bits) >= hands + 2;
    return isStraighter || (rank > top && rank >= TEN);
  };
}

/** What is left of a range when these cards are known to be elsewhere. */
export const remaining = (range: ByCombo, dead: readonly Card[]): ByCombo => {
  const possible = allHands(dead);
  return range.map((weight, combo) => weight * possible[combo]);
};

/**
 * What the next card can do. An out makes the hero the favourite against
 * everything the others can have. Danger is the chance that a hand which is
 * behind now gets past the hero.
 */
function nextCard(hole: Hole, board: readonly Card[], ranges: readonly ByCombo[]): DecisionFacts['next'] {
  if (board.length < 3 || board.length > 4) return null;
  const multiplied = (values: readonly number[]): number => values.reduce((a, b) => a * b, 1);
  const before = aheadOf(hole, board);
  const now = multiplied(ranges.map((range) => averageOver(remaining(range, [...hole, ...board]), before)));
  const unseen = newDeck().filter((card) => !hole.includes(card) && !board.includes(card));
  const after = unseen.map((card) => {
    const cards = [...board, card];
    const beaten = aheadOf(hole, cards);
    const lost = before.map((x, combo) => Math.max(0, x - beaten[combo]));
    const left = ranges.map((range) => remaining(range, [...hole, ...cards]));
    return {
      ahead: multiplied(left.map((range) => averageOver(range, beaten))),
      passed: 1 - multiplied(left.map((range) => 1 - averageOver(range, lost) / (averageOver(range, before) || 1))),
    };
  });
  const outs = now < 0.5 ? after.filter(({ ahead }) => ahead >= 0.55 && ahead - now >= 0.15).length : 0;
  return {
    outs,
    hit: outs / unseen.length,
    danger: now >= 0.5 ? sum(after.map(({ passed }) => passed)) / unseen.length : 0,
    volatility: unseen.filter(changesBoard(board)).length / unseen.length,
  };
}

/* ------------------------------------------------------------------ */
/* Ranges                                                              */
/* ------------------------------------------------------------------ */

/** How much more of the chosen part of a range the hero's cards make impossible than of the rest. */
function removal(range: ByCombo, hole: Hole, isPart: (combo: number) => boolean): number {
  const part = range.map((weight, combo) => (isPart(combo) ? weight : 0));
  const rest = range.map((weight, combo) => (isPart(combo) ? 0 : weight));
  const taken = (weights: ByCombo): number => 1 - massWithout(weights, hole) / massOf(weights);
  if (massOf(part) <= 0.02 * massOf(range) || massOf(rest) === 0) return 0;
  return Math.max(0, taken(part) - taken(rest));
}

function villainFacts(state: HandState, seat: number, hole: Hole, all: ByCombo, preflopEquity: number): VillainFacts {
  const { board, config } = state;
  const possible = allHands([...hole, ...board]);
  const range = remaining(all, [...hole, ...board]);
  const combos = massOf(range);
  const beaten = board.length > 0 ? aheadOf(hole, board) : null;
  const byClass = new Map<RangeClass, { mass: number; beaten: number }>();
  if (beaten) {
    range.forEach((weight, combo) => {
      if (weight === 0) return;
      const key = rangeClassOf(COMBOS[combo], board);
      const entry = byClass.get(key) ?? { mass: 0, beaten: 0 };
      byClass.set(key, { mass: entry.mass + weight, beaten: entry.beaten + weight * beaten[combo] });
    });
  }
  return {
    seat,
    position: positionOf(config, seat),
    name: config.seats[seat].name,
    grid: toGrid(range, possible),
    combos,
    width: combos / massOf(possible),
    beaten: beaten ? averageOver(range, beaten) : preflopEquity,
    classes: RANGE_CLASSES.flatMap((key) => {
      const entry = byClass.get(key);
      return entry ? [{ key, share: entry.mass / combos, beaten: entry.beaten / entry.mass }] : [];
    }),
  };
}

/* ------------------------------------------------------------------ */
/* One decision                                                        */
/* ------------------------------------------------------------------ */

/** `event` is where the action stands in the list of events, `chosen` which option it was. */
export function decisionFacts(
  state: HandState,
  known: Knowledge,
  place: Pick<DecisionFacts, 'index' | 'event' | 'chosen'>,
  isOffPolicy: (seat: number) => boolean,
): DecisionFacts {
  const { board, config, players, pot, street } = state;
  const { hole } = config.seats[HERO];
  const { ranges, options } = known;
  const me = players[HERO];
  const rivals = rivalsOf(state, HERO);
  // Whoever is all-in stays to the end. Folds of the others then win no pot, and their share would promise that.
  const canAllFold = rivals.every((i) => players[i].stack > 0);
  // Before the flop somebody can always hold aces. A chart where everybody folds has no answer to this size.
  const isKnown = (folds: number): boolean => street > 0 || folds < 0.995;
  const allowed = legal(state);
  const toCall = priceOf(state, HERO, allowed?.toCall ?? 0);
  const faced = toCall > 0 ? facedBet(state) : null;
  const bettor = faced?.seat ?? -1;
  const measured = contenders(state, HERO);
  const main = measured.includes(bettor) ? bettor : measured[0];

  const possible = allHands(board);
  const [own, equity, theirs] = [ranges[HERO], known.equitiesOf(HERO), known.equitiesOf(main)];
  const deepest = Math.max(...rivals.map((i) => players[i].bet + players[i].stack));
  const potBefore = pot - sum(players.map((p) => p.bet));
  const order = postflopOrder(config);
  const shareWith = (range: ByCombo, chance: ByCombo, isGood: (x: number) => boolean): number =>
    averageOver(range, chance.map((x) => (isGood(x) ? 1 : 0)));

  return {
    ...place,
    street,
    board,
    hole,
    position: positionOf(config, HERO),
    spot: spotOf(state),
    bb: config.bb,
    pot: winnable(state, HERO),
    toCall,
    stack: me.stack,
    effective: Math.min(me.stack, deepest - me.bet),
    invested: me.total,
    spr: street === 0 ? 0 : Math.min(me.stack + me.bet, deepest) / potBefore,
    opponents: rivals.length,
    behind: playersBehind(state),
    inPosition: rivals.every((i) => order.indexOf(HERO) > order.indexOf(i)),
    initiative: aggressorOn(state, Math.max(0, street - 1)) === HERO,
    betFaced: faced?.size ?? 0,
    bettor,
    tier: known.tier,
    options: options.map(({ strategy: _, response, ...option }) => ({
      ...option,
      response: canAllFold && response && isKnown(response.fold) ? response : null,
      allIn: isAllIn(option.action),
    })),
    equity: known.equity,
    rangeEquity: known.rangeEquity,
    nuts: { hero: shareWith(own, equity, (x) => x >= 0.8), villain: shareWith(ranges[main], theirs, (x) => x >= 0.8) },
    rank: shareWith(own, equity, (x) => x > known.equity),
    next: nextCard(hole, board, rivals.map((i) => ranges[i])),
    blockers: {
      value: removal(ranges[main], hole, (combo) => theirs[combo] >= 0.7),
      bluffs: removal(ranges[main], hole, (combo) => theirs[combo] <= 0.35),
    },
    rangeGrid: toGrid(own, possible),
    // A trace of weight for hands outside the range, so that their cells are not empty.
    strategyGrid: options.map(({ strategy }) => toGrid(strategy, own.map((w, combo) => w + 1e-6 * possible[combo]))),
    villains: rivals.map((i) => villainFacts(state, i, hole, ranges[i], known.versus[i])),
    offPolicy: rivals.some(isOffPolicy),
  };

  /** The hero's last chips, or as many as anybody can still call. */
  function isAllIn({ kind, to }: Action): boolean {
    if (kind === 'fold' || kind === 'check') return false;
    return to >= me.bet + me.stack || (kind !== 'call' && to >= (allowed?.raise?.max ?? Infinity));
  }
}

/* ------------------------------------------------------------------ */
/* All-in                                                              */
/* ------------------------------------------------------------------ */

/** What the hand was worth on average once no more decisions were possible. */
export function allInValue(
  { config, events, players, result }: HandState,
  odds: (holes: readonly Hole[], board: readonly Card[]) => readonly { readonly equity: number }[],
): HandFacts['allInEv'] {
  const shown = events.findIndex((e) => e.t === 'reveal');
  if (!result || shown < 0 || players[HERO].folded || !events.slice(shown).some((e) => e.t === 'street')) return null;
  const { board, street } = viewAt(config, events, shown);
  const mine = result.pots.filter(({ eligible }) => eligible.includes(HERO));
  const won = sum(
    mine.map(({ amount, eligible }): Cents => {
      if (eligible.length === 1) return amount;
      const holes = eligible.map((i) => config.seats[i].hole);
      return amount * odds(holes, board)[eligible.indexOf(HERO)].equity;
    }),
  );
  return { street, equity: won / sum(mine.map((pot) => pot.amount)), net: Math.round(won - players[HERO].total) };
}
