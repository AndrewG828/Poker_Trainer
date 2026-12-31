/** The part of the history that numbers and leaks are taken from. */
import type { HandSummary } from '@/coach/types';

export type Range = '100' | '1000' | 'all';

const RANGES: readonly { readonly value: Range; readonly label: string }[] = [
  { value: '100', label: 'Last 100' },
  { value: '1000', label: 'Last 1,000' },
  { value: 'all', label: 'All' },
];

/** Only those that make a difference with this many hands. */
export const rangesFor = (hands: number): typeof RANGES => RANGES.filter(({ value }) => value === 'all' || hands > Number(value));

/** From the address, where nothing stands for all hands. */
export const readRange = (text: string | undefined): Range => RANGES.find(({ value }) => value === text)?.value ?? 'all';

/** Practice hands count for nothing. */
export const counting = (summaries: readonly HandSummary[]): readonly HandSummary[] => summaries.filter((hand) => !hand.practice);

/** Hands that were played for the bankroll. With friends the chips are only for that table. */
export const withOwnMoney = (hands: readonly HandSummary[]): readonly HandSummary[] => hands.filter((hand) => !hand.friends);

/** Oldest first, like the history, without practice hands. */
export function latest(summaries: readonly HandSummary[], range: Range): readonly HandSummary[] {
  const hands = counting(summaries);
  return range === 'all' ? hands : hands.slice(-Number(range));
}
