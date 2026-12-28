/** Which part has to play what after a new view: the stages of the timeline, spread over the seats and the chips. */
import type { Stage } from '@/game/timeline';
import { HERO } from '@/poker/rules';
import type { Cents, TableView } from '@/poker/types';
import type { TableFormats } from './amounts';
import { chipsFor, THICKNESS } from './chipStack';
import type { Counting } from './Count';
import type { TableLayout } from './layout';
import { appearAfter, dealt, fadeIn, fadeOut, gathered, middleOf, middleOfCard, paidIn, passedOn, pushed, thrown, turnedUp, vanishAfter, type Motion, type Point } from './motion';
import { betPile, chipRoom, heroParts, potPile, seatParts, type CardPlaces, type PilePlace } from './parts';
import type { Scene } from './scene';
import type { TextSizes } from './text';

/** How the table is drawn: all that a movement has to know to start and to end in the right places. */
export interface Drawing {
  readonly table: TableLayout;
  readonly text: TextSizes;
  readonly formats: TableFormats;
}

type TwoCards<T> = readonly [T, T];

export interface SeatMoves {
  readonly cards: TwoCards<Motion | null>;
  /** When each of the cards turns over. */
  readonly turn: TwoCards<Stage> | null;
  /** A hand that was just thrown away: it is drawn for the last time. */
  readonly thrown: TwoCards<Motion> | null;
  readonly stack: Counting | null;
}

/** Always the same object, so that a seat at rest is not drawn again. */
const AT_REST: SeatMoves = { cards: [null, null], turn: null, thrown: null, stack: null };

const both = <T,>(make: (order: 0 | 1) => T): TwoCards<T> => [make(0), make(1)];

/** How much later the second card of a hand turns, as a share of the time for both. Together they would look like a door. */
const FOLLOWS = 0.2;
const oneByOne = (stage: Stage): TwoCards<Stage> => both((order) => partOf(stage, order * FOLLOWS, 1 - FOLLOWS + order * FOLLOWS));

/** The view before this one, if it shows the same hand. */
const beforeIn = ({ now, before }: Pick<Scene, 'now' | 'before'>): TableView | null => (before?.config.id === now.config.id ? before : null);

/** Chips behind and in front of a player before this view. A new hand starts from what everybody brings. */
function chipsBefore(scene: Scene, seat: number): { readonly stack: Cents; readonly bet: Cents; readonly won: Cents } {
  return beforeIn(scene)?.seats[seat] ?? { stack: scene.now.config.seats[seat].stack, bet: 0, won: 0 };
}

export function seatMoves(scene: Scene, { table }: Drawing, seat: number): SeatMoves {
  const { now, times, pace } = scene;
  if (!times || !pace) return AT_REST;
  const place = table.seats[seat];
  const is = now.seats[seat];
  const was = beforeIn(scene)?.seats[seat];
  const middle = (places: CardPlaces, order: 0 | 1) => middleOfCard(place.pod, places[order]);

  const moves: { -readonly [K in keyof SeatMoves]?: SeatMoves[K] } = {};
  if (times.deal) {
    const places = seat === HERO ? heroParts(table).cards : seatParts(table, place).backs;
    const stages = times.deal[seat];
    moves.cards = both((order) => dealt(table, middle(places, order), places[order].width, order, stages[order], pace));
    if (seat === HERO && times.look) moves.turn = oneByOne(times.look);
  }
  if (times.reveal && seat !== HERO && was && !was.hole && is.hole) {
    const { backs, faces } = seatParts(table, place);
    const turn = oneByOne(times.reveal);
    moves.cards = both((order) => turnedUp(backs[order], faces[order], turn[order], pace));
    moves.turn = turn;
  }
  if (times.fold && seat !== HERO && was && !was.folded && is.folded) {
    const { backs } = seatParts(table, place);
    const stage = times.fold;
    moves.thrown = both((order) => thrown(table, middle(backs, order), order, stage, pace));
  }
  const counts = times.chips ?? times.award;
  const from = chipsBefore(scene, seat).stack;
  if (counts && from !== is.stack && !pace.still) moves.stack = { from, ...counts };
  return Object.keys(moves).length > 0 ? { ...AT_REST, ...moves } : AT_REST;
}

/** A stack of chips that may be on its way. */
export interface Chipped {
  readonly amount: Cents;
  readonly motion: Motion | null;
}

/** Chips in one place and the amount beside them, while something happens to them. */
export interface PileMoves {
  /** Usually one stack. More while chips arrive or leave. */
  readonly piles: readonly Chipped[];
  readonly shown: Cents;
  readonly counting: Counting | null;
  readonly label: Motion | null;
}

export interface PotMoves extends PileMoves {
  /** Label and chips together: they move aside for the first chips that arrive. */
  readonly shift: Motion | null;
}

/** What the label of the pot says. A pot that is given away keeps its amount until it has gone. */
const potShown = (scene: Scene): Cents => scene.now.pot || (beforeIn(scene)?.pot ?? 0);

/** Where the chips of the pot stand. */
export const potStack = (scene: Scene, { table, text, formats }: Drawing): PilePlace => potPile(table, formats.bet(potShown(scene)), formats.unit !== null, text);

/** One stack becomes another when the chips have arrived. */
const swapped = (was: Cents, is: Cents, stage: Stage, still: boolean): readonly Chipped[] => [
  { amount: was, motion: vanishAfter(stage, { still }) },
  { amount: is, motion: appearAfter(stage, { still }) },
];

/** The bets land on top of each other, so that they are a stack before they become the new one. It is the lowest that `seat` can stand on. */
function discsUnder(scene: Scene, seat: number): number {
  const last = beforeIn(scene);
  if (!last) return 0;
  const discs = (amount: Cents): number => chipsFor(amount, last.config.bb).length;
  const landed = last.seats.slice(0, seat).reduce((sum, { bet }) => sum + discs(bet), discs(last.collected));
  return Math.max(0, Math.min(landed, discs(last.pot) - discs(last.seats[seat].bet)));
}

/** What the chips in front of a player do: in from the stack, back to it, or into the pot with everybody else's. */
export function betMoves(scene: Scene, drawing: Drawing, seat: number): PileMoves | null {
  const { table, text, formats } = drawing;
  const { now, times, pace } = scene;
  if (!times || !pace) return null;
  const was = chipsBefore(scene, seat).bet;
  const { bet } = now.seats[seat];
  const pileOf = (amount: Cents) => betPile(table.seats[seat], formats.bet(amount), text);
  const plate = plateOf(table, seat);

  if (times.collect && was > 0) {
    const stack = potStack(scene, drawing);
    const place = { ...stack, y: stack.y - discsUnder(scene, seat) * THICKNESS * stack.size };
    return { piles: [{ amount: was, motion: gathered(pileOf(was), place, times.collect, pace) }], shown: was, counting: null, label: fadeOut(partOf(times.collect, 0, 0.25)) };
  }
  if (!times.chips || was === bet) return null;
  if (bet < was) {
    // Nobody could call all of it.
    const back = { amount: was - bet, motion: pushed(pileOf(was), plate, times.chips, pace) };
    return bet > 0 ? { piles: [{ amount: bet, motion: null }, back], shown: bet, counting: null, label: null } : { piles: [back], shown: was, counting: null, label: fadeOut(partOf(times.chips, 0, 0.5)) };
  }
  const counting = pace.still ? null : { from: was, ...times.chips };
  const added = { amount: bet - was, motion: paidIn(pileOf(bet), plate, times.chips, pace) };
  if (was === 0) return { piles: [added], shown: bet, counting, label: fadeIn(times.chips) };
  const stacks = swapped(was, bet, times.chips, pace.still);
  return { piles: pace.still ? stacks : [...stacks, added], shown: bet, counting, label: null };
}

/** From one share of a stage to another. */
const partOf = ({ at, ms }: Stage, from: number, to: number): Stage => ({ at: at + ms * from, ms: ms * (to - from) });

/** The pot grows with every bet, its stack only when the bets arrive there. */
export function potMoves(scene: Scene, { table, text }: Drawing): PotMoves | null {
  const { now, times, pace } = scene;
  if (!times || !pace) return null;
  const { deal, chips, collect, award } = times;
  if (!chips && !collect && !award) return null;
  const was = beforeIn(scene) ?? { pot: 0, collected: 0 };
  const shown = potShown(scene);
  const shift = collect && was.collected === 0 && !pace.still ? passedOn({ x: chipRoom(table.pot.h, text.pot) / 2, y: 0 }, { x: 0, y: 0 }, collect, pace) : null;

  if (award) {
    // The chips of this pot leave all at once. What is left are side pots for others.
    const leaving = { at: 0, ms: award.at };
    if (now.pot > 0) return { piles: swapped(was.collected, now.pot, leaving, pace.still), shown, counting: null, label: null, shift };
    return { piles: [{ amount: was.collected, motion: vanishAfter(leaving, pace) }], shown, counting: null, label: fadeOut(partOf(award, 0, 0.6)), shift };
  }
  const counting = was.pot < now.pot && chips && !pace.still ? { from: was.pot, ...chips } : null;
  const piles = collect ? swapped(was.collected, now.collected, collect, pace.still) : [{ amount: now.collected, motion: null }];
  return { piles, shown, counting, label: deal && chips ? fadeIn(chips) : null, shift };
}

/** The button goes to the next player while the blinds are posted. */
export function buttonMove({ now, before, times, pace }: Scene, { table }: Drawing): Motion | null {
  if (!before || !times?.deal || !times.chips || !pace || before.config.button === now.config.button) return null;
  const spot = ({ config }: TableView) => middleOf(table.seats[config.button].button);
  return passedOn(spot(now), spot(before), times.chips, pace);
}

/** Stacks in which a pot travels to one winner, and the time between two of them as a share of the way. */
const STACKS = 3;
const STACK_GAP = 0.13;

/** A pot on its way to its winners, each share in a few stacks one after the other. */
export function winnings(scene: Scene, drawing: Drawing): readonly Chipped[] {
  const { table } = drawing;
  const { now, times, pace } = scene;
  if (!times?.award || !pace) return [];
  const { award } = times;
  const pot = potStack(scene, drawing);
  const way = 1 - (STACKS - 1) * STACK_GAP;
  return now.seats.flatMap(({ seat, won }) => {
    const amount = won - chipsBefore(scene, seat).won;
    if (amount <= 0) return [];
    return Array.from({ length: STACKS }, (_, i) => ({ amount: amount / STACKS, motion: pushed(pot, plateOf(table, seat), partOf(award, i * STACK_GAP, i * STACK_GAP + way), pace) }));
  });
}

/** Middle of the plate, where the chips of a player are. */
function plateOf(table: TableLayout, seat: number): Point {
  const { pod } = table.seats[seat];
  const { plate } = seat === HERO ? heroParts(table).plate : seatParts(table, table.seats[seat]).closed;
  return middleOf({ ...plate, x: pod.x + plate.x, y: pod.y + plate.y });
}
