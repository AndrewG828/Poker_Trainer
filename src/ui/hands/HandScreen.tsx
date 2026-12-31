import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { HandReview, HandSummary } from '@/coach/types';
import { listed } from '@/coach/words';
import { formatMoney } from '@/poker/format';
import { replay } from '@/poker/script';
import { SEAT_NAMES } from '@/poker/seatNames';
import type { HandConfig } from '@/poker/types';
import { counted } from './listing';
import { useStore } from '@/store/createStore';
import { getHand, handHistory, hasRecord } from '@/store/history';
import type { HandRecord } from '@/store/types';
import { copy } from '@/ui/friends/share';
import { BackIcon, Button, CopyIcon, EmptyState, goBack, IconButton, QuestionIcon, routeHref, Screen, toast, useMediaQuery, useRoute, WarningIcon } from '@/ui/kit';
import { broughtUpToDate } from './analysis';
import { handText } from './handText';
import { NeighbourButtons } from './NeighbourButtons';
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
          <Button block icon={<CopyIcon size={20} />} onClick={() => void copyAsText(record)}>
            Copy hand as text
          </Button>
        )}
        <Facts hand={summary} config={record.script.config} bots={record.bots} />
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
            <IconButton label="Copy the hand as text" onClick={() => void copyAsText(record)}>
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

/** "Played with Sam, Kim and 2 bots." */
function company(bots: HandRecord['bots']): string {
  const people = bots.flatMap(({ person, name }) => (person ? [name] : []));
  const rest = bots.length - people.length;
  return `Played with ${listed([...people, ...(rest > 0 ? [counted(rest, 'bot')] : [])])}. `;
}

const Facts = ({ hand: { practice, friends, position, players, time }, config: { sb, bb }, bots }: { readonly hand: HandSummary; readonly config: HandConfig; readonly bots: HandRecord['bots'] }) => (
  <p className="hr-facts">
    {practice && 'Practice, not counted. '}
    {friends && company(bots)}
    {SEAT_NAMES[position].title}, {players} players, blinds {formatMoney(sb)}/{formatMoney(bb)}. {moment(time, Date.now())}.
  </p>
);

/** Undefined while it is being read, null when only the summary is left. Read again when a review has been added. */
function useRecord(id: string, summary: object | null): HandRecord | null | undefined {
  const [record, setRecord] = useState<HandRecord | null>();
  useEffect(() => {
    if (!summary) return;
    let isCurrent = true;
    void getHand(id)
      .then((found) => found && broughtUpToDate(found))
      .then((found) => isCurrent && setRecord(found));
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

async function copyAsText({ script, summary }: HandRecord): Promise<void> {
  if (await copy(handText(replay(script), summary.time))) toast('Hand copied as text');
  else toast('This browser does not allow copying here', { icon: <WarningIcon /> });
}
