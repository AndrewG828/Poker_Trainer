import { useEffect, useRef } from 'react';
import { brain } from '@/game/app';
import { secureRng } from '@/poker/cards';
import { Button, EmptyState, Glass, ProgressRing, Screen, Segmented, SettingsButton, Spinner, useWide, WarningIcon } from '@/ui/kit';
import type { View } from './address';
import { createBook } from './book';
import { Charts } from './Charts';
import { createDrill } from './drill/drill';
import { DrillView } from './drill/DrillView';
import { memory } from './memory';
import { useAddress } from './useAddress';
import { useChartIndex } from './useChartIndex';
import './ranges.css';

const book = createBook(brain);
const drill = createDrill({ book, memory, rng: secureRng() });

/** Which hands to play before the flop: to look up, and to practise. */
export default function RangesScreen() {
  const { index, progress, hasFailed, retry } = useChartIndex(brain);
  const { view, place, show, go } = useAddress(index);
  const isWide = useWide();
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Both views share one scroller, and each starts at its top.
    content.current?.closest('[data-scroller]')?.scrollTo(0, 0);
  }, [view]);

  const views = (
    <Glass capsule className="r-views">
      <Segmented<View>
        size="sm"
        label="View"
        options={[
          { value: 'charts', label: 'Charts' },
          { value: 'drill', label: 'Drill' },
        ]}
        value={view}
        onChange={show}
      />
    </Glass>
  );

  return (
    <Screen
      title="Ranges"
      className="r-screen"
      compact={false}
      leading={isWide && views}
      trailing={
        <>
          {!isWide && views}
          <SettingsButton />
        </>
      }
    >
      <div ref={content} className="r-content">
        {index && place ? (
          view === 'drill' ? (
            <DrillView drill={drill} index={index} />
          ) : (
            <Charts book={book} index={index} place={place} go={go} />
          )
        ) : hasFailed ? (
          <EmptyState
            icon={<WarningIcon />}
            title="The charts did not load"
            text="Check your connection, then try again."
            action={
              <Button variant="primary" onClick={retry}>
                Try again
              </Button>
            }
          />
        ) : (
          <div className="r-loading">
            {/* A ring at zero stands still, and looks as if nothing happened. */}
            {progress > 0 ? <ProgressRing value={progress} label="Loading the charts" /> : <Spinner size={44} label="Loading the charts" />}
            <p aria-hidden="true">Loading the charts</p>
          </div>
        )}
      </div>
    </Screen>
  );
}
