import { useDeferredValue, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { counted } from '@/ui/hands/listing';
import { useOwnQuery } from '@/ui/hands/ownQuery';
import { Waiting } from '@/ui/hands/Waiting';
import { Button, ChartIcon, EmptyState, navigate, routeHref, Row, Screen, Section, Segmented, SettingsButton } from '@/ui/kit';
import { LeakSection } from './LeakSection';
import { MoneySection } from './MoneySection';
import { NoticedSection } from './NoticedSection';
import { ENOUGH_HANDS, MANY_HANDS } from './play';
import { PlaySection } from './PlaySection';
import { rangesFor, readRange } from './range';
import type { Range } from './range';
import { missingWords } from './sentences';
import { SpotSection } from './SpotSection';
import { canCompare, StatSection } from './StatSection';
import { studyOf } from './study';
import type { Study } from './study';
import { since } from './time';
import './progress.css';

export default function ProgressScreen() {
  const summaries = useStore(handHistory);
  const { last } = useOwnQuery('progress');
  const [now] = useState(() => Date.now());
  const wanted = useMemo(() => summaries && { summaries, range: readRange(last) }, [summaries, last]);
  // A long history takes a moment to add up: the page comes first, and the old numbers stay until the new ones are there.
  const ready = useDeferredValue(wanted, null);
  const study = useMemo(() => ready && studyOf(ready.summaries, ready.range), [ready]);

  if (!study) return <Page><Waiting /></Page>;
  if (study.total === 0) return <Page><NothingToShow /></Page>;
  return (
    <Page>
      <RangeSwitch study={study} range={wanted?.range ?? study.range} now={now} />
      <PlaySection study={study} now={now} />
      <MoneySection study={study} now={now} />
      {study.reviewed.length >= ENOUGH_HANDS && <LeakSection study={study} />}
      {canCompare(study) && <StatSection study={study} />}
      <SpotSection study={study} />
      {study.reviewed.length < ENOUGH_HANDS && <ComingUp study={study} />}
      <NoticedSection />
      <p className="pg-end">
        {study.own.length < study.hands.length && 'Hands with friends count for how well you play, not for your money. '}
        Hands you played again for practice are not counted anywhere on this page.
      </p>
    </Page>
  );
}

const Page = ({ children }: { readonly children: ReactNode }) => (
  <Screen title="Progress" trailing={<SettingsButton />}>
    {children}
  </Screen>
);

/** Above everything it changes. Ranges that would show the same hands are left out. */
function RangeSwitch({ study: { hands, reviewed, own, total }, range, now }: { readonly study: Study; readonly range: Range; readonly now: number }) {
  const options = rangesFor(total);
  const shown = options.some(({ value }) => value === range) ? range : 'all';
  return (
    <div className="hh-filter">
      {options.length > 1 && (
        <Segmented
          options={options}
          value={shown}
          onChange={(next) => navigate({ screen: 'progress', query: next === 'all' ? {} : { last: next } }, { replace: true })}
          label="Hands that count"
        />
      )}
      <p role="status">
        {counted(hands.length)} {since(hands[0].time, now)}
        {missingWords(hands.length - reviewed.length, own.length === hands.length)}
      </p>
    </div>
  );
}

/** Instead of a page full of numbers that say nothing yet. */
const ComingUp = ({ study }: { readonly study: Study }) => (
  <Section title="With more hands" footer="Fewer hands would only show luck.">
    {!canCompare(study) && <Row title="Your habits against balanced play" value="soon" />}
    <Row title={`What you give up per 100 hands${study.winRate ? '' : ', and your win rate'}`} value={`from ${ENOUGH_HANDS}`} />
    <Row title="Leaks: mistakes that keep coming back" value={`from ${MANY_HANDS}`} />
  </Section>
);

const NothingToShow = () => (
  <EmptyState
    icon={<ChartIcon />}
    title="Nothing to measure yet"
    text="After your first hands you will see here how well you play, what it costs you, and how your money develops."
    action={
      <Button variant="primary" href={routeHref('play')}>
        Play a hand
      </Button>
    }
  />
);
