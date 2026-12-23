import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { HandReview, HandSummary } from '@/coach/types';
import { formatMoney } from '@/poker/format';
import { replay } from '@/poker/script';
import type { HandConfig } from '@/poker/types';
import { useStore } from '@/store/createStore';
import { getHand, handHistory, hasRecord } from '@/store/history';
import type { HandRecord } from '@/store/types';
import { BackIcon, Button, EmptyState, goBack, IconButton, QuestionIcon, routeHref, Screen, toast, useMediaQuery, useRoute, WarningIcon } from '@/ui/kit';
import { handText } from './handText';
import { NeighbourButtons } from './NeighbourButtons';
import { seatName } from './reading';
import { Remembered } from './Remembered';
import { Replayer } from './Replayer';
import { Waiting } from './Waiting';
import { moment, shortMoment } from './when';
import './hands.css';

/** Room for the full date beside the tab bar, and for a second button. */
const ROOMY = '(min-width: 1000px)';
/** Without the tab bar on top there is room for a short date. */
const PHONE = '(min-width: 360px) and (max-width: 759px)';

export default function HandScreen() {
  // Fixed for the life of the screen: it is still there for a moment after the address has changed.
  const [{ id: wanted, query }] = useState(useRoute());
  const id = wanted ?? '';
  const summaries = useStore(handHistory);
  const summary = summaries?.find((hand) => hand.id === id) ?? null;
  const record = useRecord(id, summary);
  const isRoomy = useMediaQuery(ROOMY);
  const isPhone = useMediaQuery(PHONE);

  let content: ReactNode;
  if (!summaries || (summary && record === undefined)) {
    content = <Waiting />;
  } else if (!summary) {
    content = (
      <EmptyState
        icon={<QuestionIcon />}
        title="Hand not found"
        text="It may have been deleted, or the link is from another device."
        action={<Button href={routeHref('hands')}>All hands</Button>}
      />
    );
  } else if (!record) {
    content = <Remembered hand={summary} isOld={!hasRecord(id)} />;
  } else {
    content = (
      <Replayer
        key={record.review ? 'reviewed' : 'bare'} // opens with the most important decision once there is a review
        record={record}
        start={record.review && decisionIn(record.review, query.d)}
      >
        {!isRoomy && (
          <Button block icon={<CopyIcon />} onClick={() => void copy(record)}>
            Copy hand as text
          </Button>
        )}
        <Facts hand={summary} config={record.script.config} />
      </Replayer>
    );
  }

  const date = isRoomy ? moment : isPhone ? shortMoment : null;
  return (
    <Screen
      title={(summary && date?.(summary.time, Date.now())) ?? 'Hand'}
      leading={
        <IconButton label="Back to all hands" onClick={() => goBack('hands')}>
          <BackIcon />
        </IconButton>
      }
      trailing={
        <>
          <NeighbourButtons id={id} query={query} />
          {record && isRoomy && (
            <IconButton label="Copy the hand as text" onClick={() => void copy(record)}>
              <CopyIcon />
            </IconButton>
          )}
        </>
      }
      className="hr"
    >
      {content}
    </Screen>
  );
}

const Facts = ({ hand: { practice, position, players, time }, config: { sb, bb } }: { readonly hand: HandSummary; readonly config: HandConfig }) => (
  <p className="hr-facts">
    {practice && 'Practice, not counted. '}
    {seatName(position)}, {players} players, blinds {formatMoney(sb)}/{formatMoney(bb)}. {moment(time, Date.now())}.
  </p>
);

/** Undefined while it is being read, null when only the summary is left. Read again when a review has been added. */
function useRecord(id: string, summary: object | null): HandRecord | null | undefined {
  const [record, setRecord] = useState<HandRecord | null>();
  useEffect(() => {
    if (!summary) return;
    let isCurrent = true;
    void getHand(id).then((found) => isCurrent && setRecord(found));
    return () => {
      isCurrent = false;
    };
  }, [id, summary]);
  return record;
}

/** Links count the decisions of the summary, which leaves out those the solver could not judge. */
function decisionIn({ decisions }: HandReview, wanted: string | undefined): number | null {
  const judged = decisions.flatMap(({ facts }, i) => (facts.tier === 'none' ? [] : [i]));
  return wanted === undefined ? null : (judged[Number(wanted)] ?? null);
}

async function copy({ script, summary }: HandRecord): Promise<void> {
  try {
    await navigator.clipboard.writeText(handText(replay(script), summary.time));
    toast('Hand copied as text');
  } catch {
    toast('This browser does not allow copying here', { icon: <WarningIcon /> });
  }
}

const CopyIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="8.6" y="7.8" width="11" height="13" rx="2.6" />
    <path d="M15.4 4.9a2.6 2.6 0 0 0-2.4-1.7H7a2.6 2.6 0 0 0-2.6 2.6v7.8a2.6 2.6 0 0 0 1.8 2.5" />
  </svg>
);
