import { useEffect, useRef, useState } from 'react';
import { Segmented, Sheet } from '@/ui/kit';
import type { SegmentedOption } from '@/ui/kit';
import { DecisionTab } from './DecisionTab';
import { LuckTab } from './LuckTab';
import { RangeTab } from './RangeTab';
import { Timeline } from './Timeline';
import type { ReviewBodyProps, ReviewSheetProps } from './types';
import { useStepKeys } from './useStepKeys';
import { useUnits } from './useUnits';
import './review.css';

type Tab = 'decision' | 'range' | 'luck';

const TABS: readonly SegmentedOption<Tab>[] = [
  { value: 'decision', label: 'Decision' },
  { value: 'range', label: 'Range' },
  { value: 'luck', label: 'Luck' },
];

/** What scrolls fades out this close to the head of the sheet (`.k-sheet-body`), in px. */
const UNDER_HEAD = 12;

/** The full story of a hand, decision by decision. */
export function ReviewSheet({ open, onClose, start, ...rest }: ReviewSheetProps) {
  return (
    <Sheet open={open} onClose={onClose} title="Hand review" className="rv-sheet">
      <Story key={`${rest.review.handId} ${start}`} start={start} {...rest} />
    </Sheet>
  );
}

/** Lives as long as the sheet is on screen, so every opening starts at the asked decision. */
function Story({ start, aboutThem = false, ...rest }: Omit<ReviewSheetProps, 'open' | 'onClose'>) {
  const [decision, setDecision] = useState(start);
  const mark = useRef<HTMLDivElement>(null);
  const count = rest.review.decisions.length;
  useStepKeys(mark, (step) => setDecision((at) => Math.min(count - 1, Math.max(0, at + step))));
  useEffect(() => {
    const [part, scroller] = [mark.current?.querySelector('.rv-read'), mark.current?.closest('.k-sheet-body')];
    // Not `scrollIntoView`: the sheet is still on its way, and that would move the page as well.
    if (aboutThem && part && scroller) scroller.scrollTop += part.getBoundingClientRect().top - scroller.getBoundingClientRect().top - UNDER_HEAD;
  }, [aboutThem]);
  return (
    <div ref={mark}>
      <ReviewBody {...rest} decision={decision} onDecision={setDecision} />
    </div>
  );
}

/** The content of the sheet, for pages that bring their own frame. */
export function ReviewBody({ review, config, decision, onDecision, onRetry }: ReviewBodyProps) {
  const units = useUnits(config.bb);
  const [tab, setTab] = useState<Tab>('decision');
  const { decisions } = review;
  const at = Math.min(decisions.length - 1, Math.max(0, decision));
  const shown = decisions[at];
  if (!shown) {
    return (
      <div className="rv-story">
        <LuckTab review={review} units={units} />
      </div>
    );
  }
  return (
    <div className="rv-story">
      <div className="rv-top">
        <Timeline review={review} config={config} at={at} units={units} onAt={onDecision} />
        <Segmented label="Part of the review" options={TABS} value={tab} onChange={setTab} />
      </div>
      {tab === 'decision' && <DecisionTab key={at} decision={shown} units={units} onRetry={onRetry && (() => onRetry(at))} />}
      {tab === 'range' && <RangeTab decision={shown} units={units} />}
      {tab === 'luck' && <LuckTab review={review} units={units} />}
    </div>
  );
}
