import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { chosenOption } from '@/coach/facts';
import { isDoubtful } from '@/coach/outcome';
import type { HandReview, Outcome, ReviewedDecision } from '@/coach/types';
import { formatAmountWithUnit } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import { CardRow } from '@/ui/cards';
import { Button, GradeBadge, Pill, Popover, Sheet } from '@/ui/kit';
import { asPlayed } from './causes';
import { Chances, ChancesLine } from './Chances';
import { describe, Dot, onDotKeys, verdictOf } from './Dot';
import { Balanced, MoveRows } from './MoveRows';
import { spokenMoves, tellsCost } from './moves';
import { Pager } from './Pager';
import { Mix } from './PlayBars';
import { playsOf } from './plays';
import { ReadLine } from './ReadLine';
import { gainOf, isRightAgainstThem } from './reads';
import type { ReviewCardProps } from './types';
import { useMoves } from './useMoves';
import type { Moves } from './useMoves';
import { useStepKeys } from './useStepKeys';
import { useUnits } from './useUnits';
import { Head, VerdictHead } from './Verdict';
import { spokenAdvice, STREET_NAMES } from './words';
import './review.css';

/** The card rises to where the table's buttons are: a finger that is still busy there must not press anything. */
const SETTLE_MS = 300;
const NEXT_MS = 600;

/** After a hand: was it good, why, and what the best play was. One decision at a time, the most expensive one first. */
export function ReviewCard(props: ReviewCardProps) {
  return <Card key={props.review.handId} {...props} />;
}

function Card({ review, bb, onAll, onRetry, onNext, onClose }: ReviewCardProps) {
  const { decisions, focus, outcome } = review;
  const units = useUnits(bb);
  const opening = openingOf(review);
  const start = opening ?? Math.max(0, focus);
  /** The decision on show. Null: the hand in one line. */
  const [at, setAt] = useState<number | null>(opening);
  const shown = at === null ? undefined : decisions[at];
  const subject = shown ?? subjectOf(review);
  const moves = useMoves(subject, units);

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
    <VerdictHead key={at} decision={shown} units={units} cost={!tellsCost(moves.moves, moves.level)} />
  ) : (
    <Head
      eyebrow={decisions.length > 0 ? <GradeBadge grade="best">No mistakes</GradeBadge> : 'Hand over'}
      headline={isPlain(outcome) ? <span className="rv-line">{outcome.text}</span> : outcome.label}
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
          <Brief outcome={outcome} subject={subject} moves={moves} units={units} />
        )}
        <Spoken>{shown ? spokenPage(shown, moves, units) : [outcome.text, subject && spokenSubject(subject, moves, units)].filter(Boolean).join(' ')}</Spoken>
      </div>
    </Sheet>
  );
}

/** The decision that the result speaks of: the fold that ended the hand for the player, or else the most interesting one. */
function subjectOf({ decisions, focus }: HandReview): ReviewedDecision | undefined {
  const last = decisions.at(-1);
  return last && chosenOption(last.facts)?.action.kind === 'fold' ? last : (decisions[focus] ?? last);
}

/**
 * The decision to open. Null for a hand without mistakes, which needs only one line,
 * unless one of its decisions needs a word: about these players, or because another play looks better.
 */
function openingOf(review: HandReview): number | null {
  const { decisions, focus } = review;
  if (decisions.some((d) => !d.verdict.free)) return Math.max(0, focus);
  const hasGain = (d: ReviewedDecision | undefined): boolean => d !== undefined && gainOf(d) !== null;
  const open = hasGain(decisions[focus]) ? focus : decisions.findIndex((d) => isDoubtful(d) || (d === subjectOf(review) && hasGain(d)));
  return open < 0 ? null : open;
}

interface BriefProps {
  readonly outcome: Outcome;
  readonly subject: ReviewedDecision | undefined;
  readonly moves: Moves;
  readonly units: AmountUnits;
}

/** A hand without mistakes: what it comes down to, and the moves of the decision that this is about. */
function Brief({ outcome, subject, moves, units }: BriefProps) {
  return (
    <>
      {!isPlain(outcome) && <p className="rv-text">{outcome.text}</p>}
      {subject && <MoveRows {...moves} units={units} caption={<ChancesLine decision={subject} isTold={outcome.text.includes('%')} />} />}
    </>
  );
}

/** Nothing worth a label happened: the sentence takes its place. */
const isPlain = ({ label }: Outcome): boolean => label === 'Clean';

interface PageProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
  /** Opens the full review at the part about these players. */
  readonly onOpen: (e: MouseEvent) => void;
}

function Page({ decision, units, onOpen }: PageProps) {
  const plays = useMemo(() => playsOf(decision, units), [decision, units]);
  const { moves, level } = useMoves(decision, units);
  /** Then the numbers of balanced play would contradict the praise. The full review sets them side by side. */
  const { read } = decision.verdict;
  const readLine = <ReadLine decision={decision} units={units} isCaption={read && moves.length > 0} onOpen={onOpen} />;
  return (
    <>
      <MoveRows moves={moves} level={level} units={units} caption={read ? readLine : isRightAgainstThem(decision) && <Balanced />} />
      <p className="rv-text">{decision.text.body}</p>
      {(!read || moves.length === 0) && readLine}
      <Chances decision={read ? asPlayed(decision, plays) : decision} />
      {!read && level !== 'beginner' && plays.length > 1 && <Mix plays={plays} />}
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

function spokenPage(decision: ReviewedDecision, { moves, level }: Moves, units: AmountUnits): string {
  const gain = gainOf(decision);
  const read = decision.reads && gain !== null && `${spokenAdvice(decision.reads, gain, units)}.`;
  const verdict = tellsCost(moves, level) ? verdictOf(decision) : describe(decision, units);
  return [`${verdict}. ${decision.text.headline}.`, spokenMoves(moves, level, units), read].filter(Boolean).join(' ');
}

/** "Flop. Best move: fold, your play." */
const spokenSubject = ({ facts }: ReviewedDecision, { moves, level }: Moves, units: AmountUnits): string => (moves.length > 0 ? `${STREET_NAMES[facts.street]}. ${spokenMoves(moves, level, units)}` : '');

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
