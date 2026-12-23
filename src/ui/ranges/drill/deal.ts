/** Deals the next question of the drill. */
import type { ChartNode } from '@/brain/types';
import { COMBO_CLASS, COMBOS, type Rng } from '@/poker/cards';
import type { Hole } from '@/poker/types';
import { type Book, follow, reaches, seek } from '../book';
import { isRaise, lastOf, type Trail } from '../line';
import { lessonsOf } from './lessons';
import { type DrillLog, dueLapse, scoresByKind, type Spot } from './log';
import { type Kind, KINDS, plansFor } from './spots';

export interface Deal extends Spot {
  /** The charts that lead to the decision, its own at the end. */
  readonly trail: Trail;
  /** The higher card first. */
  readonly cards: Hole;
  /** It went wrong before. */
  readonly again: boolean;
}

/** Index of an entry, chosen as often as its weight says. -1 when there is nothing to choose from. */
export function pickWeighted(weights: readonly number[], rng: Rng): number {
  let left = rng.unit() * weights.reduce((sum, weight) => sum + weight, 0);
  let last = -1;
  for (const [i, weight] of weights.entries()) {
    if (!(weight > 0)) continue;
    if (left < weight) return i;
    left -= weight;
    last = i;
  }
  return last;
}

function cardsFor(hand: number, rng: Rng): Hole {
  const combos = COMBOS.filter((_, i) => COMBO_CLASS[i] === hand);
  const [low, high] = combos[rng.below(combos.length)];
  return [high, low];
}

/** Lets the raise sizes of a chart come up as often as they are played. The others follow, for lines that do not go on after the first. */
const bySharesOf =
  (rng: Rng) =>
  ({ actions, total }: ChartNode): readonly string[] => {
    const raises = actions.flatMap(({ token }, i) => (isRaise(token) && total[i] > 0 ? [{ token, share: total[i] }] : []));
    const first = pickWeighted(raises.map(({ share }) => share), rng);
    return [...raises.slice(first, first + 1), ...raises.filter((_, i) => i !== first)].map(({ token }) => token);
  };

/** What goes wrong is asked more often. Before anything is known, every kind counts as a little shaky. */
function appetite(log: DrillLog, kind: Kind): number {
  const score = scoresByKind(log).get(kind);
  const errors = score && score.of >= 5 ? 1 - score.right / score.of : 0.3;
  return 1 + 2 * errors;
}

/** Lines that lead nowhere are simply drawn again. This is more often than ever needed. */
const ATTEMPTS = 24;
/** Questions until the same one may come again, sooner where there are few of them, and until the same hand may. */
const FRESH_SPOT = 20;
const FRESH_HAND = 3;
/** Fewer hands to choose from than this are too few. */
const FEW = 12;

/** `seen` are the last deals, the newest at the end. Null when there is no chart for the chosen practice. */
export async function dealNext(book: Book, log: DrillLog, seen: readonly Deal[], rng: Rng): Promise<Deal | null> {
  const lapse = dueLapse(log);
  // Never two in a row: old mistakes are a part of the practice, not all of it.
  if (lapse && !seen.at(-1)?.again) {
    const { players, depth, line, hand } = lapse;
    const trail = await follow(book, lapse, line);
    if (reaches(trail, line) && lastOf(trail).reach[hand] > 0) return { players, depth, line, hand, trail, cards: cardsFor(hand, rng), again: true };
  }

  const { setup, focus } = log;
  const plans = KINDS.map((kind) => (focus === 'all' || focus === kind ? plansFor(kind, setup.players) : []));
  const appetites = KINDS.map((kind, i) => (plans[i].length > 0 ? appetite(log, kind) : 0));
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const options = plans[pickWeighted(appetites, rng)] ?? [];
    const plan = options[pickWeighted(options.map(({ weight }) => weight), rng)];
    if (!plan) return null;
    const trail = await seek(book, setup, plan.pattern, bySharesOf(rng));
    if (!reaches(trail, plan.pattern)) continue;
    const { line } = lastOf(trail);
    const lessons = lessonsOf(trail);
    // Hardly a hand to learn from: the chart is too rough as a whole.
    const count = lessons.filter((weight) => weight > 0).length;
    if (count < FEW) continue;
    const stale = new Set([
      ...seen.slice(-Math.min(FRESH_SPOT, Math.floor(count / 2))).flatMap((deal) => (deal.line === line ? [deal.hand] : [])),
      ...seen.slice(-FRESH_HAND).map((deal) => deal.hand),
    ]);
    const hand = pickWeighted(lessons.map((weight, i) => (stale.has(i) ? 0 : weight)), rng);
    if (hand >= 0) return { ...setup, line, hand, trail, cards: cardsFor(hand, rng), again: false };
  }
  return null;
}
