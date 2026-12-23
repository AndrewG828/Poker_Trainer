import { useEffect, useMemo, useRef } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { ChevronDownIcon, ChevronUpIcon, Glass, IconButton, navigate } from '@/ui/kit';
import type { Route, RouteInput } from '@/ui/kit';
import { listingOf, neighboursOf } from './listing';

/** The button that was pressed with the keyboard: it has the focus on the next page too, to be pressed again. */
let pressed: string | null = null;

/** On to the hand above or below in the list this one was opened from. The way back still leads to the list. */
export function NeighbourButtons({ id, query }: Pick<Route, 'query'> & { readonly id: string }) {
  const summaries = useStore(handHistory);
  const near = useMemo(() => summaries && neighboursOf(listingOf(summaries, query), id), [summaries, query, id]);
  const group = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (pressed) group.current?.querySelector<HTMLElement>(`[aria-label="${pressed}"]`)?.focus();
    pressed = null;
  }, []);
  if (!near) return null;

  const button = (label: string, to: RouteInput | null, icon: ReactNode) => {
    const go = ({ currentTarget }: MouseEvent) => {
      if (!to) return;
      pressed = currentTarget.matches(':focus-visible') ? label : null;
      navigate(to, { replace: true });
    };
    return (
      <IconButton label={label} surface="plain" aria-disabled={!to} onClick={go}>
        {icon}
      </IconButton>
    );
  };
  return (
    <Glass ref={group} capsule size="control" className="hr-near">
      {button('Newer hand', near.newer, <ChevronUpIcon />)}
      {button('Older hand', near.older, <ChevronDownIcon />)}
    </Glass>
  );
}
