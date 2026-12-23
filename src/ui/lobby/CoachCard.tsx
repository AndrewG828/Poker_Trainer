import { useEffect, useState } from 'react';
import { useStore } from '@/store/createStore';
import { handHistory } from '@/store/history';
import { ChevronRightIcon, HintIcon, routeHref, TargetIcon } from '@/ui/kit';
import { focusOf, isKnown, tipOf } from './coaching';
import type { Coaching } from './coaching';
import { whenIdle } from './start';

/** What the coach has to say, or null as long as the hands have not been read. That takes a moment, so it waits until the screen stands. */
function useCoaching(): Coaching | null {
  const hands = useStore(handHistory);
  const [, setRead] = useState<typeof hands>(null);
  const isReady = hands !== null && isKnown(hands);
  useEffect(() => {
    if (!hands || isReady) return;
    const read = () => {
      focusOf(hands);
      setRead(hands);
    };
    return whenIdle(read, { after: 120, latest: 800 });
  }, [hands, isReady]);
  return isReady ? (focusOf(hands) ?? tipOf(new Date())) : null;
}

/** Today's focus. It leads to the numbers it comes from; a tip has none and is only read. */
export function CoachCard() {
  const coaching = useCoaching();
  // Blank rather than a tip that turns into something else before anybody can read it.
  if (!coaching) return <div className="l-coach l-coach-blank k-card k-surface" aria-hidden="true" />;
  const { kind, title, text } = coaching;
  const body = (
    <>
      <span className="l-coach-icon">{kind === 'focus' ? <TargetIcon /> : <HintIcon />}</span>
      <span className="l-coach-text">
        <span className="l-coach-label">{kind === 'focus' ? 'Today’s focus' : 'Tip of the day'}</span>
        <span className="l-coach-title">{title}</span>
        <span className="l-coach-tip">{text}</span>
      </span>
      {kind === 'focus' && <ChevronRightIcon size={16} className="k-row-chevron" />}
    </>
  );
  return kind === 'focus' ? (
    <a className="l-coach k-card k-surface" href={routeHref('progress')}>
      {body}
    </a>
  ) : (
    <div className="l-coach k-card k-surface">{body}</div>
  );
}
