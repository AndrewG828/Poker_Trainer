import { useMemo, useRef } from 'react';
import type { ReactNode } from 'react';
import { session } from '@/game/app';
import { replay as rebuild } from '@/poker/script';
import { isOpen } from '@/poker/types';
import { createStore, useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import type { HandRecord } from '@/store/types';
import { GradeGlyph, navigate, prefersStill, useMediaQuery } from '@/ui/kit';
import { ReviewBody } from '@/ui/review/ReviewSheet';
import { gradeWord } from '@/ui/review/words';
import { Felt } from '@/ui/table/Felt';
import { useChances } from './chances';
import { decisionAt, eventInto, filmOf, frameBefore, lastFrame, viewOf } from './film';
import { tell } from './happening';
import { NoReview } from './NoReview';
import { reworded } from './rewording';
import { Spoken } from './Spoken';
import { Transport } from './Transport';
import { useReplay } from './useReplay';
import { useReplayKeys } from './useReplayKeys';

/** Table and review side by side: on large screens and on a phone on its side. */
const SPLIT = '(min-width: 1000px), (min-width: 760px) and (max-height: 500px)';

/** Everybody's cards face up. Whoever wants that wants it for the next hand as well. */
const cardsUp = createStore(false);

interface ReplayerProps {
  readonly record: HandRecord;
  /** Index of the decision to open with. Default: the one the coach finds most important. */
  readonly start: number | null;
  /** Under the review. */
  readonly children: ReactNode;
}

/** The table at any moment of a finished hand, with the review of the decision it belongs to. */
export function Replayer({ record, start, children }: ReplayerProps) {
  const { script, bots, review: stored } = record;
  const level = useStore(settings, (s) => s.level);
  const units = useStore(settings, (s) => s.units);
  const isSplit = useMediaQuery(SPLIT);
  const isUp = useStore(cardsUp);
  const stage = useRef<HTMLElement>(null);

  const hand = useMemo(() => rebuild(script), [script]);
  const review = useMemo(() => stored && reworded(hand, stored, level, units), [hand, stored, level, units]);
  const film = useMemo(() => filmOf(hand), [hand]);
  const canOpen = isOpen(film.config);
  const open = canOpen && isUp;
  const last = lastFrame(film);
  const marks = useMemo(() => (review?.decisions ?? []).map(({ facts, verdict }) => ({ frame: frameBefore(film, facts.event), grade: verdict.grade })), [film, review]);
  const frames = marks.map(({ frame }) => frame);

  const replay = useReplay(film, frames[start ?? review?.focus ?? -1] ?? frames[0] ?? last);
  const { frame } = replay;
  const view = useMemo(() => viewOf(film, frame), [film, frame]);
  const chances = useChances(view, open);
  const text = tell(eventInto(film, frame), film.config, units);
  const decision = decisionAt(frames, frame);
  /** The decision that is open in this frame. */
  const judged = frame === frames[decision] ? review?.decisions[decision] : undefined;

  const stepDecision = (direction: 1 | -1) => {
    const next = direction > 0 ? frames.find((at) => at > frame) : frames.findLast((at) => at < frame);
    replay.jump(next ?? (direction > 0 ? last : 0));
  };
  const uncoverTable = (toleratedPx: number) => {
    const scroller = stage.current?.closest('[data-scroller]');
    if (!isSplit && scroller && scroller.scrollTop > toleratedPx) scroller.scrollTo({ top: 0, behavior: prefersStill() ? 'auto' : 'smooth' });
  };
  const showing =
    <A extends readonly unknown[]>(move: (...args: A) => void) =>
    (...args: A) => {
      uncoverTable(120);
      move(...args);
    };
  const jump = showing(replay.jump);
  useReplayKeys({ step: showing(replay.step), stepDecision: showing(stepDecision), toggle: showing(replay.toggle), start: () => jump(0), end: () => jump(last) });

  // Only the table still knows how to go on from the hand it has just finished.
  const canRetry = useStore(session, ({ hand, phase }) => hand?.config.id === film.config.id && (phase === 'over' || phase === 'broke'));
  const retry = (n: number) => {
    session.retry(n);
    navigate('table');
  };

  return (
    <div className="hr-page">
      <section ref={stage} className="hr-stage" aria-label="Table" onFocus={({ target }) => target.matches(':focus-visible') && uncoverTable(0)}>
        <div className="hr-felt">
          <Felt view={view} bots={bots} pace={replay.pace} replay open={open} chances={chances} />
        </div>
        <Transport replay={replay} last={last} marks={marks} text={text} onDecision={stepDecision} open={open} onOpen={canOpen ? cardsUp.set : undefined}>
          {judged && !isSplit ? ( // with the review under the table instead of beside it, its verdict is shown here as well
            <>
              <span className="hr-grade">
                <GradeGlyph grade={judged.verdict.grade} size={18} />
                {gradeWord(judged)}
              </span>{' '}
              <span className="hr-headline">{judged.text.headline}</span>
            </>
          ) : (
            <span className="hr-moment">{text}</span>
          )}
        </Transport>
        <Spoken frame={frame} text={text} judged={judged} />
      </section>
      <section className="hr-review" aria-label="Review">
        {review && review.decisions.length > 0 ? (
          <ReviewBody review={review} config={film.config} decision={decision} onDecision={(n) => replay.jump(frames[n])} onRetry={canRetry ? retry : undefined} />
        ) : (
          <NoReview record={record} />
        )}
        {children}
      </section>
    </div>
  );
}
