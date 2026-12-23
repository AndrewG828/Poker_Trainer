import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import type { HandReview, ReviewedDecision } from '@/coach/types';
import { formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { CardRow } from '@/ui/cards';
import { Button, GradeBadge, Pill, Popover, Sheet, useMediaQuery } from '@/ui/kit';
import { asPlayed } from './causes';
import { Chances, ChancesLine } from './Chances';
import { describe, Dot, onDotKeys } from './Dot';
import { Pager } from './Pager';
import { Mix, Versus } from './PlayBars';
import { compare, playsOf } from './plays';
import { PlayTable } from './PlayTable';
import { ReadLine } from './ReadLine';
import { gainOf } from './reads';
import type { ReviewCardProps } from './types';
import { useStepKeys } from './useStepKeys';
import { useUnits } from './useUnits';
import { Head, VerdictHead } from './Verdict';
import { spokenAdvice } from './words';
import './review.css';

/** The card rises to where the table's buttons are: a finger that is still busy there must not press anything. */
const SETTLE_MS = 300;
const NEXT_MS = 600;

/** Beside the table there is room for all options. The table asks for the same width before it moves over. */
const ROOMY = '(min-width: 1100px) and (min-height: 700px)';
/** As long as they are not more than this. */
const FEW = 6;

/** After a hand: was it good, why, and what the best play was. One decision at a time, the most expensive one first. */
export function ReviewCard(props: ReviewCardProps) {
  return <Card key={props.review.handId} {...props} />;
}

function Card({ review, bb, onAll, onRetry, onNext, onClose }: ReviewCardProps) {
  const { decisions, focus, outcome } = review;
  const units = useUnits(bb);
  const start = Math.max(0, focus);
  const first = decisions.at(start);
  /** One line is all a hand without mistakes needs, unless it still had something to teach about these players. */
  const isBrief = !first || (decisions.every((d) => d.verdict.free) && gainOf(first) === null);
  /** The decision on show. Null: the hand in one line. */
  const [at, setAt] = useState<number | null>(isBrief ? null : start);
  const shown = at === null ? undefined : decisions[at];
  /** Nothing worth a label happened: the sentence takes its place. */
  const isPlain = outcome.label === 'Clean';

  const since = useRef(0);
  useLayoutEffect(() => {
    since.current = performance.now();
  }, []);
  const after = (ms: number, action: () => void) => (e: MouseEvent) => {
    if (e.timeStamp - since.current >= ms) action();
  };

  const body = useRef<HTMLDivElement>(null);
  useStepKeys(body, (step) => {
    if (decisions.length > 0) setAt((now) => (now === null ? start : Math.min(decisions.length - 1, Math.max(0, now + step))));
  });

  const title = shown ? (
    <VerdictHead key={at} decision={shown} units={units} />
  ) : (
    <Head
      eyebrow={decisions.length > 0 ? <GradeBadge grade="best">No mistakes</GradeBadge> : 'Hand over'}
      headline={isPlain ? <span className="rv-line">{outcome.text}</span> : outcome.label}
    />
  );

  return (
    <Sheet
      open
      onClose={onClose}
      modal={false}
      detents={['fit']}
      wide="side"
      className="rv-card"
      title={title}
      trailing={decisions[0] && <CardRow cards={decisions[0].facts.hole} width={22} label="Your cards" />}
      footer={
        <>
          <div className="rv-foot">
            {decisions.length > 1 ? <Dots decisions={decisions} at={at} start={start} units={units} onAt={setAt} /> : <span className="rv-result-name">Result</span>}
            <Result review={review} units={units} isBrief={!shown} />
          </div>
          <div className="rv-buttons">
            {shown && onRetry && (
              <Button shape="concentric" onClick={after(SETTLE_MS, () => onRetry(at ?? start))}>
                Retry
              </Button>
            )}
            {decisions.length > 0 && (
              <Button shape="concentric" onClick={after(SETTLE_MS, () => onAll(at ?? start))}>
                All streets
              </Button>
            )}
            <Button variant="primary" shape="concentric" onClick={onNext ? after(NEXT_MS, onNext) : after(SETTLE_MS, onClose)}>
              {onNext ? 'Next hand' : 'Done'}
            </Button>
          </div>
        </>
      }
    >
      <div ref={body} className="rv-card-body">
        {shown ? (
          <Pager at={at ?? start} onAt={setAt} pages={decisions.map((d, i) => ({ key: i, content: <Page decision={d} units={units} onOpen={after(SETTLE_MS, () => onAll(i, true))} /> }))} />
        ) : (
          <Brief review={review} isPlain={isPlain} />
        )}
        <Spoken>{shown ? spokenPage(shown, units) : outcome.text}</Spoken>
      </div>
    </Sheet>
  );
}

/** A hand without mistakes. The chances of its most interesting decision follow, unless the text names them already. */
function Brief({ review: { decisions, focus, outcome }, isPlain }: { readonly review: HandReview; readonly isPlain: boolean }) {
  const key = decisions[focus];
  return (
    <>
      {!isPlain && <p className="rv-text">{outcome.text}</p>}
      {key && !outcome.text.includes('%') && <ChancesLine decision={key} />}
    </>
  );
}

interface PageProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
  /** Opens the full review at the part about these players. */
  readonly onOpen: (e: MouseEvent) => void;
}

function Page({ decision, units, onOpen }: PageProps) {
  const plays = useMemo(() => playsOf(decision, units), [decision, units]);
  const isRoomy = useMediaQuery(ROOMY);
  /** Then the numbers of balanced play would contradict the praise. The full review sets them side by side. */
  const { read } = decision.verdict;
  return (
    <>
      <p className="rv-text">{decision.text.body}</p>
      <ReadLine decision={decision} units={units} onOpen={onOpen} />
      <Chances decision={read ? asPlayed(decision, plays) : decision} />
      {!read && plays.length > 1 && (
        <div className="rv-plays">
          <Mix plays={plays} />
          {isRoomy && plays.length <= FEW ? <PlayTable plays={plays} units={units} /> : <Versus sides={compare(plays)} units={units} />}
        </div>
      )}
    </>
  );
}

interface DotsProps {
  readonly decisions: readonly ReviewedDecision[];
  readonly at: number | null;
  /** Where the Tab key lands while none is open. */
  readonly start: number;
  readonly units: AmountUnits;
  readonly onAt: (decision: number) => void;
}

function Dots({ decisions, at, start, units, onAt }: DotsProps) {
  const stop = at ?? start;
  return (
    <div className="rv-dots" role="radiogroup" aria-label="Decisions" style={{ '--n': decisions.length } as CSSProperties} onKeyDown={(e) => onDotKeys(e, stop, decisions.length, onAt)}>
      {decisions.map((decision, i) => (
        <Dot key={i} decision={decision} units={units} open={i === at} tabStop={i === stop} onOpen={() => onAt(i)} />
      ))}
    </div>
  );
}

/** The result of the hand and, kept apart from it, what luck had to do with it. */
function Result({ review, units, isBrief }: { readonly review: HandReview; readonly units: AmountUnits; readonly isBrief: boolean }) {
  const { net, outcome, allInLuck } = review;
  return (
    <div className="rv-result">
      <span className="num">
        {review.decisions.length > 1 && <span className="sr-only">Result: </span>}
        {formatAmountWithUnit(net, units, { sign: true })}
      </span>
      {!isBrief && (
        <Popover label={outcome.label} width={300} trigger={<Pill className="rv-luck">{outcome.label}</Pill>}>
          <h3 className="rv-pop-title">{outcome.label}</h3>
          <p className="rv-pop-text">{outcome.text}</p>
          {allInLuck !== null && <p className="rv-pop-text">{allInText(allInLuck, units)}</p>}
        </Popover>
      )}
    </div>
  );
}

function allInText(luck: number, units: AmountUnits): string {
  if (luck === 0) return 'The all-in ended exactly where it does on average.';
  return `The all-in ended ${formatAmountWithUnit(Math.abs(luck), units)} ${luck > 0 ? 'above' : 'below'} its average.`;
}

function spokenPage(decision: ReviewedDecision, units: AmountUnits): string {
  const gain = gainOf(decision);
  const read = decision.reads && gain !== null ? ` ${spokenAdvice(decision.reads, gain, units)}.` : '';
  return `${describe(decision, units)}. ${decision.text.headline}.${read}`;
}

/** Tells screen readers what is on the card, which takes no focus. The text has to change after the region exists. */
function Spoken({ children }: { readonly children: ReactNode }) {
  const [spoken, setSpoken] = useState<ReactNode>(null);
  useEffect(() => setSpoken(children), [children]);
  return (
    <span className="sr-only" role="status">
      {spoken}
    </span>
  );
}
