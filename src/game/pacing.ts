/**
 * How long everything at the table takes: the numbers of docs/DESIGN.md §5, in
 * ms at normal speed. `pace` turns them into the times for the player's settings.
 */
import type { Rng } from '@/poker/cards';
import type { ActionKind } from '@/poker/types';
import type { Settings, Speed } from '@/store/types';
import { FADE_MS } from '@/ui/kit/motion';

export { EASE, springFrames } from '@/ui/kit/motion';

/** Things that move. */
export const MOVES = {
  /** One card from the deck to a seat. */
  deal: 260,
  heroFlip: 240,
  /** Chips from the stack to the spot in front of the seat. */
  bet: 240,
  /** All bets into the pot. */
  collect: 400,
  /** The three flop cards slide out as one, then turn over one by one. */
  flopSlide: 200,
  flopFlip: 280,
  /** Turn and river. */
  cardSlide: 160,
  cardFlip: 260,
  /** Showdown, last aggressor first. */
  reveal: 260,
  /** The winning five rise. */
  lift: 200,
  /** Pot to the winner while the stack counts up. */
  award: 450,
  fold: 220,
  press: 100,
  /** The dock or a sheet changes its content. */
  panel: 220,
  /** Win chances count to their new value during an all-in run-out. */
  equityCount: 400,
} as const;

/** Time between things that move. */
export const PAUSES = {
  /** From the start of one card to the start of the next. */
  dealGap: 55,
  flopFlipGap: 90,
  revealGap: 120,
  afterAction: 250,
  beforeCollect: 300,
  beforeStreet: 350,
  /** The result stays on screen before anything else happens. */
  resultHold: 1000,
  /** From one street to the next when everybody is all-in. */
  runout: 1250,
} as const;

/** A folded hand moves this share of the way to the centre while it fades. */
export const FOLD_TRAVEL = 0.45;

const SPEEDS: Readonly<Record<Speed, number>> = { relaxed: 1.35, normal: 1, fast: 0.6, turbo: 0.3 };
/** Once the hero has folded, the rest of the hand plays in this share of the time. */
const SKIPPING = 0.3;

export interface Pace extends Readonly<Record<keyof typeof MOVES | keyof typeof PAUSES, number>> {
  /** For all other times, `thinkTime` above all: multiply by this. */
  readonly factor: number;
  /** Nothing may move: cross-fade instead. */
  readonly still: boolean;
}

const scaled = <K extends string>(times: Readonly<Record<K, number>>, change: (ms: number) => number) =>
  Object.fromEntries(Object.entries<number>(times).map(([name, ms]) => [name, Math.round(change(ms))])) as Record<K, number>;

const wantsStillness = (motion: Settings['motion']): boolean =>
  motion === 'reduced' || (motion === 'system' && typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * All times for these settings, in whole ms. With reduced motion every movement
 * is a cross-fade of 150 ms at any speed, and only the pauses follow the speed.
 */
export function pace({ speed, motion }: Pick<Settings, 'speed' | 'motion'>, skipping = false): Pace {
  const factor = SPEEDS[speed] * (skipping ? SKIPPING : 1);
  const still = wantsStillness(motion);
  return {
    ...scaled(MOVES, (ms) => (still ? FADE_MS : ms * factor)),
    ...scaled(PAUSES, (ms) => ms * factor),
    factor,
    still,
  };
}

const THINKING: Readonly<Record<ActionKind, readonly [number, number]>> = {
  fold: [350, 700],
  check: [400, 800],
  call: [600, 1100],
  bet: [800, 1600],
  raise: [800, 1600],
};
const LONGEST_THOUGHT = 2600;

/**
 * How long a bot thinks, in ms at normal speed. `big` is for all-ins and large
 * river bets, made or faced. It must never depend on the cards, or the time would
 * give the hand away.
 */
export function thinkTime(kind: ActionKind, big: boolean, rng: Pick<Rng, 'unit'>): number {
  const [shortest, longest] = THINKING[kind];
  const [from, to] = big ? [longest, LONGEST_THOUGHT] : [shortest, longest];
  // Quick decisions are more common than slow ones, as with people.
  return Math.round(from + (to - from) * rng.unit() ** 1.5);
}
