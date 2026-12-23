/** The hand list by day, cut into blocks that are drawn only when they come near the screen. */
import type { HandSummary } from '@/coach/types';
import { isQuiet } from './reading';
import { startOfDay } from './when';

const BLOCK = 24;

/** Rows that are drawn together. Their heights are fixed, so the counts alone give the height of the block. */
export interface Block {
  readonly key: string;
  readonly hands: readonly HandSummary[];
  readonly quiet: number;
}

export interface Day {
  /** Midnight. */
  readonly start: number;
  readonly hands: readonly HandSummary[];
  readonly blocks: readonly Block[];
}

function blocksOf(hands: readonly HandSummary[]): readonly Block[] {
  return Array.from({ length: Math.ceil(hands.length / BLOCK) }, (_, i) => {
    const some = hands.slice(i * BLOCK, (i + 1) * BLOCK);
    return { key: some[0].id, hands: some, quiet: some.filter(isQuiet).length };
  });
}

/** `hands` newest first. */
export function groupByDay(hands: readonly HandSummary[]): readonly Day[] {
  const days: Day[] = [];
  for (let from = 0; from < hands.length; ) {
    const start = startOfDay(hands[from].time);
    let to = from + 1;
    while (to < hands.length && hands[to].time >= start) to++;
    const own = hands.slice(from, to);
    days.push({ start, hands: own, blocks: blocksOf(own) });
    from = to;
  }
  return days;
}
