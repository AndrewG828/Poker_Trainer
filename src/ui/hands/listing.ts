/** Which hands the list shows, as it stands in the address: "#hands?filter=mistakes" or "#hands?leak=bb-overfold&last=1000". */
import { findLeaks } from '@/coach/leaks';
import { isMeasured } from '@/coach/progress';
import type { HandSummary } from '@/coach/types';
import { costOf } from '@/coach/words';
import type { AmountUnits } from '@/poker/format';
import { BIG_HAND_BB, selectHands } from '@/store/history';
import type { HandFilter } from '@/store/history';
import type { RouteInput } from '@/ui/kit';
import { addUp, written } from '@/ui/progress/money';
import { latest, readRange, withOwnMoney } from '@/ui/progress/range';
import { isLeak, leakDecision } from './leakHands';

type Query = Readonly<Record<string, string>>;

export const FILTERS: readonly { readonly value: HandFilter; readonly label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'mistakes', label: 'Mistakes' },
  { value: 'big', label: 'Big pots' },
  { value: 'practice', label: 'Practice' },
];

export interface Listing {
  /** The leak whose hands are shown. */
  readonly leak: string | null;
  readonly filter: HandFilter;
  /** Newest first. */
  readonly hands: readonly HandSummary[];
  /** Where a hand opens, at the decision that matters here. It carries the listing, so that the hand page knows its neighbours. */
  readonly routeOf: (hand: HandSummary) => RouteInput;
}

export function listingOf(summaries: readonly HandSummary[], query: Query): Listing {
  const leak = query.leak && isLeak(query.leak) ? query.leak : null;
  if (leak) {
    const kept = { leak, ...(query.last && { last: query.last }) };
    return {
      leak,
      filter: 'all',
      hands: latest(summaries, readRange(query.last)).filter((hand) => leakDecision(leak, hand) >= 0).toReversed(),
      routeOf: (hand) => ({ screen: 'hands', id: hand.id, query: { ...kept, d: String(leakDecision(leak, hand)) } }),
    };
  }
  const filter = FILTERS.find(({ value }) => value === query.filter)?.value ?? 'all';
  const kept: Query = filter === 'all' ? {} : { filter };
  return { leak, filter, hands: selectHands(summaries, filter), routeOf: (hand) => ({ screen: 'hands', id: hand.id, query: kept }) };
}

interface Neighbours {
  readonly newer: RouteInput | null;
  readonly older: RouteInput | null;
}

/** The hands above and below this one. Null when the list does not have it. */
export function neighboursOf({ hands, routeOf }: Listing, id: string): Neighbours | null {
  const at = hands.findIndex((hand) => hand.id === id);
  const route = (hand: HandSummary | undefined): RouteInput | null => (hand ? routeOf(hand) : null);
  return at < 0 ? null : { newer: route(hands[at - 1]), older: route(hands[at + 1]) };
}

export const counted = (n: number, noun = 'hand'): string => `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`;

/** What the filter means, with the number of hands it lets through. */
export const EXPLAINED: Readonly<Record<HandFilter, (n: number) => string>> = {
  all: (n) => counted(n),
  mistakes: (n) => `${counted(n)} with a mistake or a blunder`,
  big: (n) => `${counted(n)} won or lost by ${BIG_HAND_BB} bb or more`,
  practice: (n) => `${counted(n)}. Practice counts for neither money nor statistics.`,
};

/** The coach's name for a leak. Null once the player has got over it. */
export const leakTitle = (summaries: readonly HandSummary[], leak: string, last: string | undefined): string | null =>
  findLeaks(latest(summaries, readRange(last)).filter(isMeasured)).find(({ id }) => id === leak)?.title ?? null;

/** At the end of the line above a day. Chips from a table with friends are no money, so they are in no sum. */
export function dayTotal({ leak, filter }: Pick<Listing, 'leak' | 'filter'>, hands: readonly HandSummary[], units: AmountUnits['units']): string {
  if (filter === 'practice') return counted(hands.length);
  if (leak || filter === 'mistakes') return `${written(addUp(hands, units, (hand) => costOf(hand.lossBb, hand.bb)), units, false)} given up`;
  const own = withOwnMoney(hands);
  const friendly = hands.length - own.length;
  if (own.length === 0) return `${counted(hands.length)} with friends`;
  return `${counted(hands.length)}${friendly > 0 ? `, ${friendly} with friends` : ''} · ${written(addUp(own, units, (hand) => hand.net), units)}`;
}
