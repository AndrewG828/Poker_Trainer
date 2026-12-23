import { useMemo } from 'react';
import type { ReactNode } from 'react';
import type { HandSummary } from '@/coach/types';
import { useStore } from '@/store/createStore';
import { BIG_HAND_BB, handHistory } from '@/store/history';
import type { HandFilter } from '@/store/history';
import { settings } from '@/store/settings';
import { Button, CloseIcon, EmptyState, HistoryIcon, IconButton, navigate, RetryIcon, routeHref, Screen, Segmented, SettingsButton, StarIcon } from '@/ui/kit';
import { groupByDay } from './days';
import { HandList } from './HandList';
import { counted, dayTotal, EXPLAINED, FILTERS, leakTitle, listingOf } from './listing';
import { useOwnQuery } from './ownQuery';
import { Waiting } from './Waiting';
import './hands.css';

export default function HandsScreen() {
  const summaries = useStore(handHistory);
  const units = useStore(settings, (s) => s.units);
  const query = useOwnQuery('hands');
  const listing = useMemo(() => summaries && listingOf(summaries, query), [summaries, query]);
  const days = useMemo(() => listing && groupByDay(listing.hands), [listing]);
  const hrefOf = useMemo(() => (hand: HandSummary) => routeHref(listing!.routeOf(hand)), [listing]); // only called with hands of the listing

  if (!summaries || !listing || !days) return <Page><Waiting /></Page>;
  if (summaries.length === 0) return <Page><NoHands /></Page>;
  const { leak, filter, hands } = listing;
  return (
    <Page>
      {leak ? <LeakFilter title={leakTitle(summaries, leak, query.last)} count={hands.length} /> : <Filter filter={filter} count={hands.length} />}
      {hands.length === 0 ? (
        <NothingHere filter={leak ? 'mistakes' : filter} />
      ) : (
        <HandList days={days} units={units} hrefOf={hrefOf} totalOf={(some: readonly HandSummary[]) => dayTotal(listing, some, units)} />
      )}
    </Page>
  );
}

const Page = ({ children }: { readonly children: ReactNode }) => (
  <Screen title="Hands" trailing={<SettingsButton />}>
    {children}
  </Screen>
);

const Filter = ({ filter, count }: { readonly filter: HandFilter; readonly count: number }) => (
  <div className="hh-filter">
    <Segmented
      options={FILTERS}
      value={filter}
      onChange={(next) => navigate({ screen: 'hands', query: next === 'all' ? {} : { filter: next } }, { replace: true })}
      label="Show"
    />
    <p role="status">{EXPLAINED[filter](count)}</p>
  </div>
);

/** In the place of the filter while the hands behind a leak are shown. */
const LeakFilter = ({ title, count }: { readonly title: string | null; readonly count: number }) => (
  <div className="hh-leak k-surface">
    <h2>{title ?? 'Hands behind a leak'}</h2>
    <p>{counted(count)} where this cost you something</p>
    <IconButton label="Show all hands" surface="fill" size="sm" onClick={() => navigate('hands', { replace: true })}>
      <CloseIcon />
    </IconButton>
  </div>
);

const PlayButton = () => (
  <Button variant="primary" href={routeHref('play')}>
    Play a hand
  </Button>
);

const NoHands = () => (
  <EmptyState
    icon={<HistoryIcon />}
    title="No hands yet"
    text="Every hand you play is kept here, with the coach's view of each decision."
    action={<PlayButton />}
  />
);

function NothingHere({ filter }: { readonly filter: HandFilter }) {
  if (filter === 'practice') {
    return <EmptyState icon={<RetryIcon />} title="No practice hands" text="Choose Retry in a review to play a hand again from one of your decisions." />;
  }
  if (filter === 'big') {
    return <EmptyState icon={<HistoryIcon />} title="No big pots yet" text={`Hands you win or lose by ${BIG_HAND_BB} bb or more will be here.`} action={<PlayButton />} />;
  }
  return (
    <EmptyState
      icon={<StarIcon />}
      title="No mistakes"
      text="The coach has not found a mistake or a blunder in your hands. Small inaccuracies are not listed here."
      action={<PlayButton />}
    />
  );
}
