import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ChartIndex } from '@/brain/types';
import { navigate, parseRoute, useRoute } from '@/ui/kit';
import { type Place, placeQuery, type Query, readPlace, type View } from './address';
import { memory } from './memory';

export interface Address {
  readonly view: View;
  /** Null until it is known which charts there are. */
  readonly place: Place | null;
  readonly show: (view: View) => void;
  /** Goes to another chart or hand. `replace` leaves no step for the back button. */
  readonly go: (change: Partial<Place>, options?: { replace?: boolean }) => void;
}

const goTo = (query: Query, replace = false): void => navigate({ screen: 'ranges', query }, { replace });

/** Asks the address itself: it changes with the tap, this screen only when the next one has loaded. */
function hasLeftCharts(): boolean {
  const { screen, query } = parseRoute(location.hash);
  return screen !== 'ranges' || query.view === 'drill';
}

/** The address says what is shown, so links and the back button work. Without any detail it means: go on where I was. */
export function useAddress(index: ChartIndex | null): Address {
  const query = useOwnQuery();
  const isBare = Object.keys(query).length === 0;
  const view: View = isBare ? memory.get().view : query.view === 'drill' ? 'drill' : 'charts';
  const place = useMemo(() => index && readPlace(query, index, memory.get().chart), [query, index]);

  useEffect(() => {
    if (place && isBare) goTo(view === 'drill' ? { view } : placeQuery(place), true);
  }, [view, place, isBare]);

  const { players, depth, line } = place ?? {};
  useEffect(() => {
    if (players === undefined || depth === undefined || line === undefined) return;
    memory.update((old) => (view === 'drill' ? { ...old, view } : { ...old, view, chart: { players, depth, line } }));
  }, [view, players, depth, line]);

  const go = useCallback<Address['go']>(
    (change, { replace = false } = {}) => {
      // Searches and the finger on the grid write the address a little later. That must not bring anybody back.
      if (place && !hasLeftCharts()) goTo(placeQuery({ ...place, ...change }), replace);
    },
    [place],
  );
  const show = useCallback((next: View) => {
    if (next === 'drill') return goTo({ view: next });
    goTo(placeQuery({ ...memory.get().chart, hand: null }));
  }, []);
  return { view, place, go, show };
}

/** While the next screen is on its way this one is still there, but the address is no longer its own. */
function useOwnQuery(): Query {
  const { screen, query } = useRoute();
  const isMine = screen === 'ranges';
  const [last, setLast] = useState(query);
  if (isMine && last !== query) setLast(query);
  return isMine ? query : last;
}
