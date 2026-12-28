/**
 * Many hands of a made-up player, for the progress page during development and
 * for testing the leak finder. The rules, the money and the statistics are the
 * real ones. "Balanced play" is only a rough model of it: good hands bet, middling
 * ones call, and near the border both happen.
 */
import type { SpotKind } from '@/brain/types';
import { classCells, classOf, newDeck, seededRng, shuffle, type Rng } from '@/poker/cards';
import { equities } from '@/poker/equity';
import { holding, score } from '@/poker/evaluator';
import { act, createHand, legal, positionOf, postflopOrder } from '@/poker/rules';
import type { Action, Card, Cents, HandConfig, HandState, Hole, Legal, Position } from '@/poker/types';
import { clamp01 } from './facts';
import { severity } from './grade';
import { flagsOf, isAggressive, steps } from './line';
import type { ActionClass, DecisionSummary, HandSummary } from './types';

const HERO = 0;
const BB: Cents = 1000;
const NAMES = ['You', 'Kit', 'Mara', 'Theo', 'Ada', 'Nils'];
/** Monday, 30 November 2026, evening. */
const START = Date.UTC(2026, 10, 30, 18);
const SESSION = 50;

type Mix = Readonly<Record<ActionClass, number>>;

/** What the player does differently from balanced play, as chances from 0 to 1. */
export interface Habits {
  /** Gives up the big blind with a hand that should call. */
  readonly foldsBigBlind?: number;
  /** Checks the flop after raising before it, with a hand that should bet. */
  readonly missesCbets?: number;
  /** Does anything at all, in any spot. */
  readonly slips?: number;
}

/* ------------------------------------------------------------------ */
/* Rough balanced play                                                 */
/* ------------------------------------------------------------------ */

/** Share of all starting hands that are better, by class. */
const PLACE: readonly number[] = (() => {
  const quality = classCells.map(({ row, col, kind }) => {
    const [high, low] = [Math.min(row, col), Math.max(row, col)];
    if (kind === 'pair') return 1 - high * 0.055;
    return 1 - high * 0.052 - (low - high) * 0.034 - (kind === 'offsuit' ? 0.13 : 0) - low * 0.012;
  });
  const places = Array<number>(classCells.length).fill(0);
  let better = 0;
  for (const cell of [...classCells].sort((a, b) => quality[b.index] - quality[a.index])) {
    places[cell.index] = better / 1326;
    better += cell.combos;
  }
  return places;
})();

type PerSeat = Readonly<Record<Position, number>>;
/** Share of hands to raise first with, by seat, and to defend the big blind with, by the seat of the raiser. */
const OPENS: PerSeat = { UTG: 0.12, '+1': 0.14, LJ: 0.17, HJ: 0.21, CO: 0.29, BTN: 0.46, SB: 0.42, BB: 0 };
const DEFENDS: PerSeat = { UTG: 0.24, '+1': 0.26, LJ: 0.3, HJ: 0.33, CO: 0.4, BTN: 0.52, SB: 0.6, BB: 0 };
/** The opponents call raises with this many more hands than balanced play. */
const LOOSE = 0.08;

/** 1 for hands clearly better than the border, 0 for clearly worse ones, in between near it. */
const within = (place: number, border: number, width: number): number => clamp01((border - place) / width + 0.5);

const mix = (stays: number, raises: number): Mix => ({
  fold: 1 - Math.max(stays, raises),
  passive: Math.max(0, stays - raises),
  aggressive: raises,
});

interface Scene {
  readonly spot: SpotKind;
  readonly position: Position;
  readonly inPosition: boolean;
  readonly initiative: boolean;
  readonly betFaced: number;
  readonly potBb: number;
  /** Chance to beat a random hand, with something added for draws. Before the flop: share of better hands. */
  readonly quality: number;
  readonly mix: Mix;
}

function beforeTheFlop(state: HandState, seat: number, options: Legal): Pick<Scene, 'spot' | 'quality' | 'mix'> {
  const position = positionOf(state.config, seat);
  const raisers = steps(state).filter(isAggressive);
  const place = PLACE[classOf(...state.config.seats[seat].hole)];
  const at = (spot: SpotKind, stays: number, raises: number) => ({ spot, quality: place, mix: mix(stays, raises) });
  if (raisers.length === 0) {
    const raises = within(place, position === 'BB' ? 0.15 : OPENS[position], 0.05);
    return at(options.toCall > 0 ? 'open' : 'vs-limp', options.toCall > 0 ? raises : 1, raises);
  }
  const opener = positionOf(state.config, raisers[0].seat);
  if (raisers.length === 1) {
    const extra = seat === HERO ? 0 : LOOSE;
    if (position === 'BB') return at('vs-open', within(place, DEFENDS[opener] + extra, 0.1), within(place, 0.07, 0.04));
    const calls = position === 'BTN' ? 0.17 : position === 'SB' ? 0 : 0.09;
    return at('vs-open', within(place, calls + extra, 0.04), within(place, position === 'SB' ? 0.1 : 0.055, 0.03));
  }
  if (raisers.length === 2) {
    const isOpener = raisers[0].seat === seat;
    return at('vs-3bet', within(place, isOpener ? 0.42 * OPENS[position] : 0.03, 0.04), within(place, 0.02, 0.015));
  }
  return at(raisers.length === 3 ? 'vs-4bet' : 'vs-5bet', within(place, 0.035, 0.02), within(place, 0.012, 0.01));
}

function handQuality(hole: Hole, board: readonly Card[], rng: Rng): number {
  const mine = score([...hole, ...board]);
  const unseen = newDeck().filter((card) => !hole.includes(card) && !board.includes(card));
  let won = 0;
  const samples = 40;
  for (let i = 0; i < samples; i++) {
    const a = rng.below(unseen.length);
    const b = (a + 1 + rng.below(unseen.length - 1)) % unseen.length;
    const theirs = score([unseen[a], unseen[b], ...board]);
    won += theirs < mine ? 1 : theirs === mine ? 0.5 : 0;
  }
  const now = won / samples;
  if (board.length === 5) return now;
  const { flushDraw, straightDraw } = holding(hole, board);
  const draw = flushDraw ? 0.35 : straightDraw && straightDraw !== 'gutshot' ? 0.3 : straightDraw ? 0.15 : 0;
  return now + (1 - now) * draw * (board.length === 3 ? 1 : 0.5);
}

function afterTheFlop(state: HandState, seat: number, options: Legal, rng: Rng): Pick<Scene, 'spot' | 'quality' | 'mix'> {
  const quality = handQuality(state.config.seats[seat].hole, state.board, rng);
  if (options.toCall > 0) {
    const raised = steps(state).filter((step) => step.street === state.street && isAggressive(step)).length > 1;
    const border = [0, 0.52, 0.6, 0.68][state.street] + (raised ? 0.15 : 0);
    const raises = quality > 0.92 ? 0.45 : quality > 0.55 || quality < 0.35 ? 0 : 0.06;
    return { spot: raised ? 'vs-raise' : 'vs-bet', quality, mix: mix(within(-quality, -border, 0.2), raises) };
  }
  const isChecked = steps(state).some((step) => step.street === state.street);
  const bets = quality > 0.8 ? 1 : quality > 0.6 ? 0.75 : quality > 0.4 ? 0.35 : 0.55;
  const share = hasInitiative(state, seat) ? bets : isChecked ? bets * 0.7 : bets * 0.1;
  return { spot: isChecked ? 'checked-to' : 'first-to-act', quality, mix: mix(1, share) };
}

function hasInitiative(state: HandState, seat: number): boolean {
  const last = steps(state).findLast((step) => step.street < state.street && isAggressive(step));
  return last?.seat === seat;
}

function readScene(state: HandState, options: Legal, rng: Rng): Scene {
  const { seat, toCall } = options;
  const live = postflopOrder(state.config).filter((s) => !state.players[s].folded);
  const line = state.street === 0 ? beforeTheFlop(state, seat, options) : afterTheFlop(state, seat, options, rng);
  return {
    ...line,
    position: positionOf(state.config, seat),
    inPosition: live.at(-1) === seat,
    initiative: hasInitiative(state, seat),
    betFaced: line.spot === 'open' || toCall === 0 ? 0 : toCall / (state.pot - toCall),
    potBb: state.pot / BB,
  };
}

/* ------------------------------------------------------------------ */
/* Playing                                                             */
/* ------------------------------------------------------------------ */

function draw(from: Mix, rng: Rng): ActionClass {
  const roll = rng.unit();
  if (roll < from.fold) return 'fold';
  return roll < from.fold + from.passive ? 'passive' : 'aggressive';
}

/** The action for a kind of play, in the usual size. */
function actionFor(kind: ActionClass, state: HandState, { fold, check, call, raise, toCall }: Legal): Action {
  const quiet = check ?? call;
  if (kind === 'fold' && fold) return fold;
  if (kind === 'aggressive' && raise) {
    const before = state.pot - state.currentBet;
    const wish =
      state.street > 0
        ? toCall > 0
          ? 3 * state.currentBet
          : before * [0, 0.5, 0.66, 0.75][state.street]
        : state.currentBet === BB
          ? 2.5 * BB
          : state.currentBet * (state.currentBet < 4 * BB ? 3.4 : 2.3);
    const { chip } = state.config;
    // A bet that leaves less than half a pot behind is an all-in.
    const to = wish > 0.6 * raise.max ? raise.max : Math.max(raise.min, Math.round(wish / chip) * chip);
    return { kind: raise.kind, to: Math.min(to, raise.max) };
  }
  if (!quiet) throw new Error('No way to go on');
  return quiet;
}

/** How the hero really plays: balanced, apart from the habits. */
function heroPlays({ spot, position, initiative, mix: balanced }: Scene, street: number, habits: Habits, rng: Rng): ActionClass {
  const { foldsBigBlind = 0, missesCbets = 0, slips = 0 } = habits;
  const planned = draw(balanced, rng);
  if (position === 'BB' && spot === 'vs-open' && planned === 'passive' && rng.unit() < foldsBigBlind) return 'fold';
  if (street === 1 && initiative && spot !== 'vs-bet' && planned === 'aggressive' && rng.unit() < missesCbets) return 'passive';
  if (rng.unit() >= slips) return planned;
  const others = (['fold', 'passive', 'aggressive'] as const).filter((kind) => kind !== 'fold' || balanced.fold > 0);
  return others[rng.below(others.length)];
}

const FINE: Readonly<Record<ActionClass, readonly [preflop: string, postflop: string]>> = {
  fold: ['OPEN_FOLD', 'GOOD_FOLD'],
  passive: ['BB_DEFEND', 'GOOD_CALL'],
  aggressive: ['OPEN_RAISE', 'VALUE_BET'],
};

/** The reason the coach would most likely give. */
function reasonFor(did: ActionClass, isFine: boolean, { spot, quality, initiative }: Scene, street: number): string {
  if (isFine) return FINE[did][street === 0 ? 0 : 1];
  if (street === 0) {
    if (did === 'fold') return spot === 'open' ? 'OPEN_MISSED' : 'BB_OVERFOLD';
    return did === 'passive' ? 'COLD_CALL' : spot === 'open' ? 'OPEN_LOOSE' : '3BET_TOO_WIDE';
  }
  const isFacing = spot === 'vs-bet' || spot === 'vs-raise';
  if (did === 'fold') return 'OVERFOLD';
  if (did === 'passive') return isFacing ? 'OVERCALL' : street === 1 && initiative ? 'CBET_MISSED' : 'VALUE_MISSED';
  return isFacing ? 'RAISE_NO_FOLDS' : quality < 0.4 ? 'BLUFF_NO_FOLDS' : 'TOO_THIN';
}

function decide(did: ActionClass, scene: Scene, street: HandState['street'], rng: Rng): DecisionSummary {
  const { mix: gto, potBb } = scene;
  const isRegular = gto[did] >= 0.1;
  // Whatever balanced play does at all is worth about the same as its other choices.
  const lossBb = isRegular ? 0 : gto[did] > 0 ? 0.01 * potBb : potBb * (0.03 + 0.17 * rng.unit() ** 2);
  return {
    street,
    spot: scene.spot,
    position: scene.position,
    inPosition: scene.inPosition,
    initiative: scene.initiative,
    betFaced: scene.betFaced,
    did,
    gto,
    grade: isRegular ? (gto[did] >= 0.4 ? 'best' : 'good') : severity({ loss: lossBb, excused: false }, potBb, 'solver', 'standard'),
    lossBb,
    trivial: street === 0 && gto[did] === 1 && (scene.quality > 0.55 || scene.quality < 0.02),
    templateId: reasonFor(did, isRegular, scene, street),
  };
}

/** Result with the luck of an all-in taken out: only for hands with one opponent left, like in the app. */
function expectedNet(state: HandState): number {
  const net = state.result?.net[HERO] ?? 0;
  const live = state.players.flatMap((p, seat) => (p.folded ? [] : [seat]));
  const allIn = steps(state).findLast((step) => step.seat === HERO);
  const isOpen = state.players.some((p) => !p.folded && p.allIn) && allIn !== undefined && allIn.street < 3;
  if (!isOpen || live.length !== 2 || !live.includes(HERO)) return net;
  const holes = [HERO, ...live.filter((seat) => seat !== HERO)].map((seat) => state.config.seats[seat].hole);
  const known = state.board.slice(0, allIn.street === 0 ? 0 : allIn.street + 2);
  const { equity } = equities(holes, known, 2_000)[0];
  const paid = state.players[HERO].total;
  const pot = state.players.reduce((sum, p) => sum + p.total, 0);
  return Math.round(equity * pot - paid);
}

function dealHand(n: number, rng: Rng): HandConfig {
  const deck = shuffle(newDeck(), rng);
  const [a, b, c, d, e] = deck.slice(2 * NAMES.length);
  return {
    id: `sample-${n}`,
    number: n + 1,
    button: n % NAMES.length,
    sb: BB / 2,
    bb: BB,
    chip: BB / 10,
    seats: NAMES.map((name, seat) => ({ id: `${seat}`, name, stack: 100 * BB, hole: [deck[2 * seat], deck[2 * seat + 1]] })),
    runout: [a, b, c, d, e],
  };
}

function playOne(n: number, habits: Habits, rng: Rng): HandSummary {
  let state = createHand(dealHand(n, rng));
  const decisions: DecisionSummary[] = [];
  for (let options = legal(state); options; options = legal(state)) {
    const scene = readScene(state, options, rng);
    const wanted = options.seat === HERO ? heroPlays(scene, state.street, habits, rng) : draw(scene.mix, rng);
    const action = actionFor(wanted, state, options);
    if (options.seat === HERO) {
      const did = action.kind === 'fold' ? 'fold' : action.kind === 'check' || action.kind === 'call' ? 'passive' : 'aggressive';
      decisions.push(decide(did, scene, state.street, rng));
    }
    state = act(state, action);
  }
  const { config, board, result } = state;
  return {
    id: config.id,
    time: START + Math.floor(n / SESSION) * 45 * 3_600_000 + (n % SESSION) * 35_000,
    players: config.seats.length,
    position: positionOf(config, HERO),
    bb: BB,
    net: result?.net[HERO] ?? 0,
    expectedNet: expectedNet(state),
    lossBb: decisions.reduce((sum, d) => sum + d.lossBb, 0),
    hole: config.seats[HERO].hole,
    board,
    decisions,
    flags: flagsOf(state, HERO),
    practice: false,
    reviewed: true,
  };
}

/** The same seed always gives the same hands. The habits may change from hand to hand. */
export function sampleHands(count: number, seed: number, habitsAt: (n: number) => Habits = () => ({})): readonly HandSummary[] {
  const rng = seededRng(seed);
  return Array.from({ length: count }, (_, n) => playOne(n, habitsAt(n), rng));
}
