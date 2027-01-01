import { useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import type { SessionState } from '@/game/types';
import { formatMoney } from '@/poker/format';
import { HERO } from '@/poker/rules';
import { decisionsIn } from '@/poker/script';
import type { HandState, TableView } from '@/poker/types';
import { bankroll } from '@/store/bankroll';
import { shallowEqual, useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import type { Settings, TableSetup } from '@/store/types';
import { LeaveFriends } from '@/ui/friends/LeaveFriends';
import { PeopleSheet } from '@/ui/friends/PeopleSheet';
import { toast, useMediaQuery } from '@/ui/kit';
import { HintCard } from '@/ui/review/HintCard';
import { ReviewCard } from '@/ui/review/ReviewCard';
import { ReviewSheet } from '@/ui/review/ReviewSheet';
import { VerdictPill } from '@/ui/review/VerdictPill';
import { Felt } from '../Felt';
import { useSession } from '../session';
import { Dock } from './Dock';
import { emptyTable } from './emptyTable';
import { LeaveSheet } from './LeaveSheet';
import { onwardIn } from './onward';
import { liveVerdict } from './review';
import { SeatSheet } from './SeatSheet';
import { TopBar } from './TopBar';
import { useCallToTurn } from './useCallToTurn';
import { useCommands } from './useCommands';
import { useCovered } from './useCovered';
import { useKeptFocus } from './useKeptFocus';
import { useLast } from './useLast';
import { useMakeRoom } from './useMakeRoom';
import { useMoveOver } from './useMoveOver';
import { useNextHandNotice } from './useNextHandNotice';
import { useOpponent } from './useOpponent';
import { useReading } from './useReading';
import { useSlideOut } from './useSlideOut';
import { announcement, spoken } from './words';

/** From this width on the review stands beside the table instead of covering a part of it. table.css asks the same question. */
const ROOMY = '(min-width: 1100px)';
const REVIEW_BESIDE_SEATS = '(orientation: landscape) and (max-height: 500px)';
/** From the end of a hand to the next one, when hands follow by themselves. */
const AUTO_NEXT_MS = 2600;
/** They wait this long for the coach. On a slow device a review can take longer, and is then found in the history. */
const PATIENCE_MS = 8000;

/** Practice is played on another cloth, so that nobody ever mistakes it for a hand that counts. */
const practiceFelt = (usual: Settings['felt']): Settings['felt'] => (usual === 'graphite' ? 'midnight' : 'graphite');

const wishes = ({ units, autoReview, autoNext, livePill, felt }: Settings) => ({ unit: units, autoReview, autoNext, livePill, felt });

/** What only happens at a table with friends. */
export interface Together {
  readonly leave: () => void;
  /** The player is there again after a turn has passed without them. */
  readonly comeBack: () => void;
  /** Deals although somebody is not ready. Only for whoever has opened the table. */
  readonly deal: () => void;
}

interface OpenTableProps {
  readonly state: SessionState;
  readonly setup: TableSetup;
  readonly together?: Together;
}

/** The felt, and around it everything the player can do. */
export function OpenTable({ state, setup, together }: OpenTableProps) {
  const session = useSession();
  const { phase, bots, hand, view, pace, runout, hint, live, review, reviewing, practice, isOutOfChips, seen, company } = state;
  const { unit, autoReview, autoNext, livePill, felt } = useStore(settings, wishes, shallowEqual);
  const units = useMemo(() => ({ units: unit, bb: setup.bb }), [unit, setup.bb]);
  const table = useMemo(() => view ?? emptyTable(setup, bots), [view, setup, bots]);

  /** At a table with friends the player says it once, and then waits for the others. */
  const way = company ? onwardIn(company).kind : 'next';
  const isCovered = useCovered();
  const reading = useReading(state, way === 'away' ? 'off' : autoReview, isCovered);
  const opponent = useOpponent(bots);
  /** The hand in which the player has asked to leave. Once it is over there is nothing left to ask. */
  const [leavingIn, setLeavingIn] = useState<string | null>(null);
  const [isParting, setParting] = useState(false);
  const [arePeopleOpen, setPeopleOpen] = useState(false);
  const [hiddenHint, setHiddenHint] = useState<HandState | null>(null);
  /** The player has folded and did not want to wait for the end. It stays true until new cards come. */
  const [hasJumped, setJumped] = useState(false);
  /** What was on its way when the player did not want to wait for it. */
  const [rushed, setRushed] = useState<TableView | null>(null);
  if (hasJumped && !state.skipping && phase !== 'over' && phase !== 'broke') setJumped(false);
  const isHintOpen = hint !== null && hiddenHint !== hand;
  const isHintShown = useSlideOut(isHintOpen, '.rv-hint');
  const isCardShown = useSlideOut(reading.isCardOpen, '.rv-card');

  const place = useRef<HTMLDivElement>(null);
  const isRoomy = useMediaQuery(ROOMY);
  const isReviewBeside = useMediaQuery(REVIEW_BESIDE_SEATS);
  useMoveOver(place, reading.isCardOpen && isRoomy);
  useKeptFocus();
  useMakeRoom(place, isHintOpen ? '.rv-hint' : reading.isCardOpen ? '.rv-card' : null);

  useNextHandNotice(company?.nextAt ?? null, reading.isCardOpen || reading.sheet !== null);
  useCallToTurn(company !== null && phase === 'your-turn', () => {
    opponent.close();
    setPeopleOpen(false);
  });

  const isRunning = hand !== null && !hand.over && !practice;
  const isLeaving = isRunning && leavingIn === hand.config.id;

  const isReading = isCovered || reading.isBusy || reading.isCardOpen || opponent.isOpen || isLeaving || isParting || arePeopleOpen;
  const hasMore = reviewing !== null && autoReview !== 'off';
  const nextIn = autoNext && phase === 'over' && !practice && !isReading && way === 'next' ? (hasMore ? PATIENCE_MS : AUTO_NEXT_MS) : undefined;
  useEffect(() => {
    if (nextIn === undefined) return;
    const timer = setTimeout(() => session.next(), nextIn);
    return () => clearTimeout(timer);
  }, [nextIn, hand, session]);

  const toggleHint = () => {
    if (hint === null) session.hint();
    else setHiddenHint(isHintOpen ? hand : null);
  };
  const skip = () => {
    if (state.skipping) setJumped(true);
    setRushed(view);
    session.skip();
  };
  const leave = () => {
    const before = bankroll.get().balance;
    session.leave();
    const chips = bankroll.get().balance - before;
    if (chips > 0) toast(`You left with ${formatMoney(chips)}`);
  };
  const askToLeave = () => {
    if (together) setParting(true);
    else if (isRunning && !hand.players[HERO].folded) setLeavingIn(hand.config.id);
    else leave();
  };
  const goOn = () => {
    session.next();
    if (company) reading.setCard(false);
  };
  const topUp = () => {
    if (!session.rebuy()) toast('Your bankroll is too small for that');
    else if (phase === 'broke') session.next();
  };

  useCommands(({ do: command }) => {
    if (command === 'hint' && phase === 'your-turn') toggleHint();
    else if (command === 'next' && way !== 'away' && (phase === 'playing' || phase === 'thinking')) skip();
    else if (command === 'back' && isHintOpen) toggleHint();
    else if (command === 'back' && reading.isCardOpen) reading.setCard(false);
    else return false;
    return true;
  });
  const onFelt = (e: MouseEvent) => {
    if (!(e.target as Element).closest('button')) skip();
  };

  const verdict = hand && liveVerdict(live, decisionsIn(hand), livePill);
  /** The review counts the decisions it has, the session all of the hand: after practice these are not the same. Cards that only others know cannot be played again. */
  const retry = company ? undefined : (at: number) => review && session.retry(review.decisions[at].facts.index);
  const openReview = (decision: ReviewedDecision) => review && reading.setSheet(review.decisions.indexOf(decision));
  const isDockCovered = reading.isCardOpen && !isRoomy;
  const areSeatsCovered = (isHintOpen && !isRoomy) || (isDockCovered && !isReviewBeside);
  const lastHint = useLast(hint);
  const lastReview = useLast(review);
  return (
    <div ref={place} className="ts" data-empty={!view || undefined} data-reading={reading.isCardOpen || undefined} data-hint={isHintOpen || undefined} data-felt={practice ? practiceFelt(felt) : undefined}>
      <TopBar
        state={state}
        isHintOpen={isHintOpen}
        onHint={toggleHint}
        onTopUp={topUp}
        onLeave={askToLeave}
        onEndPractice={() => session.endPractice()}
        onPeople={() => setPeopleOpen(true)}
      />
      <div className="ts-stage" onClick={onFelt}>
        <Felt view={table} bots={bots} pace={view && view !== rushed ? pace : null} replay={state.queued !== null} chances={runout} onSeat={(at) => at !== HERO && opponent.open(at - 1)} isCovered={areSeatsCovered} />
      </div>
      <Dock
        state={state}
        units={units}
        verdict={verdict && <VerdictPill decision={verdict} bb={setup.bb} />}
        isSkipping={hasJumped}
        onSkip={skip}
        isCovered={isDockCovered}
        isWaiting={reading.isWaiting}
        autoNext={hasMore ? undefined : nextIn}
        onReview={() => reading.setCard(!reading.isCardOpen)}
        onDecision={openReview}
        onNext={goOn}
        onDeal={together?.deal}
        onBack={phase === 'over' ? goOn : together?.comeBack}
        onEndPractice={() => session.endPractice()}
        onRebuy={topUp}
        onLeave={leave}
      />
      <p className="sr-only" role="status">
        {announcement(state, spoken(units), hasJumped)}
      </p>

      {isHintShown && lastHint && <HintCard facts={lastHint.facts} onClose={toggleHint} />}
      {isCardShown && lastReview && (
        <ReviewCard
          review={lastReview}
          bb={setup.bb}
          onAll={reading.setSheet}
          onRetry={retry}
          onNext={isOutOfChips || way === 'wait' ? undefined : goOn}
          onClose={() => reading.setCard(false)}
        />
      )}
      {lastReview && hand && (
        <ReviewSheet open={reading.sheet !== null} onClose={() => reading.setSheet(null)} review={lastReview} config={hand.config} start={reading.sheet ?? 0} aboutThem={reading.aboutThem} onRetry={retry} />
      )}
      {opponent.at >= 0 && (
        <SeatSheet
          open={opponent.isOpen}
          onClose={opponent.close}
          bot={bots[opponent.at]}
          seat={table.seats[opponent.at + 1]}
          seen={seen[bots[opponent.at].id]}
          players={table.seats.length}
          units={units}
          friend={company?.people.find(({ id }) => id === bots[opponent.at].id)}
        />
      )}
      {hand && <LeaveSheet open={isLeaving} hand={hand} units={units} onClose={() => setLeavingIn(null)} onLeave={leave} />}
      {company && together && (
        <>
          <PeopleSheet open={arePeopleOpen} company={company} units={units} onClose={() => setPeopleOpen(false)} />
          <LeaveFriends open={isParting} company={company} onClose={() => setParting(false)} onLeave={together.leave} />
        </>
      )}
    </div>
  );
}
