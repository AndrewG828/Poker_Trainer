/**
 * What the dock shows. It follows from the session alone, so it can be tested
 * without a browser. How it looks is up to the panels.
 */
import type { ReviewedDecision } from '@/coach/types';
import { canBeAsked, priceOn } from '@/game/queue';
import { buyInOf } from '@/game/table';
import type { Queued, SessionState } from '@/game/types';
import { HERO } from '@/poker/rules';
import { betFacts, presets, type BetFacts, type Preset } from '@/poker/sizing';
import type { Cents, HandState, Legal, Street } from '@/poker/types';
import { meIn } from '@/ui/friends/words';
import { onwardIn, type Onward } from './onward';

export interface Price {
  readonly need: number;
  readonly prize: Cents;
  readonly allIn: boolean;
}

/** The player has to act. */
export interface ActDock {
  readonly kind: 'act';
  /** Different for every decision. */
  readonly id: string;
  readonly state: HandState;
  readonly legal: Legal;
  /** Null when there is nothing to call. */
  readonly price: Price | null;
  /** Null when the player may only call or fold. */
  readonly sizes: { readonly facts: BetFacts; readonly presets: readonly Preset[] } | null;
}

/** Others are acting, and the player still has something to decide later in the hand. */
export interface WaitDock {
  readonly kind: 'wait';
  /** What it would cost to stay in right now. 0: nothing. */
  readonly price: Cents;
  readonly queued: Queued | null;
}

/** The hand goes on without the player, or plays itself out. */
export interface WatchDock {
  readonly kind: 'watch';
  readonly folded: boolean;
  /** The player's chance in an all-in run-out. */
  readonly chance: { readonly win: number; readonly tie: number } | null;
}

export interface DecisionMark {
  /** Index of the decision within the hand. */
  readonly index: number;
  readonly street: Street;
  /** Null as long as there is no verdict. */
  readonly decision: ReviewedDecision | null;
}

export interface OverDock {
  readonly kind: 'over';
  readonly marks: readonly DecisionMark[];
  /** The solver is still working on the verdicts that are missing. */
  readonly isReviewing: boolean;
  /** What it costs a player without chips to go on. Null for everybody else. */
  readonly rebuy: Cents | null;
  /** Null at a table for one, where the next hand comes when the player wants it. */
  readonly onward: Onward | null;
}

/** The player has let a turn pass, so the dealer checks and folds for them until they are back. */
export interface AwayDock {
  readonly kind: 'away';
}

/** The engine is still on its way. */
interface LoadingDock {
  readonly kind: 'loading';
  /** 0..1 */
  readonly progress: number;
}

export type DockModel = ActDock | WaitDock | WatchDock | OverDock | AwayDock | LoadingDock;

/**
 * Only chips that are at stake count. What one player puts in beyond all others
 * comes back: to an opponent who bets more than the player has, and to the player
 * who calls the full price of a big blind that is all-in for less.
 */
function priceOf({ players }: HandState, toCall: Cents): Price {
  const { total, stack } = players[HERO];
  const others = players.filter((_, seat) => seat !== HERO).map((p) => p.total);
  const mine = Math.min(total + toCall, Math.max(...others));
  const prize = others.reduce((sum, theirs) => sum + Math.min(theirs, mine), total);
  const cost = mine - total;
  return { need: cost / (cost + prize), prize, allIn: toCall === stack };
}

function act(state: HandState, legal: Legal): ActDock {
  const { toCall } = legal;
  const facts = betFacts(state);
  return {
    kind: 'act',
    id: `${state.config.id}/${state.events.length}`,
    state,
    legal,
    price: toCall > 0 ? priceOf(state, toCall) : null,
    sizes: facts && { facts, presets: presets(state) },
  };
}

/** One mark for each decision of the player, in order. Practice starts with the decision that is played again. */
function marksOf({ events }: HandState, { live, review, practice }: Pick<SessionState, 'live' | 'review' | 'practice'>): DecisionMark[] {
  const ready = review?.decisions ?? live;
  return events
    .flatMap((e) => (e.t === 'action' && e.seat === HERO ? [e.street] : []))
    .map((street, index) => ({ index, street, decision: ready.find(({ facts }) => facts.index === index) ?? null }))
    .filter(({ index }) => index >= (practice?.decision ?? 0));
}

export function dockFor(session: SessionState): DockModel {
  const { phase, loading, hand, view, legal, queued, runout, setup, isOutOfChips, company } = session;
  if (phase === 'loading' || !hand || !view) return { kind: 'loading', progress: loading?.progress ?? 0 };
  if (phase === 'your-turn' && legal) return act(hand, legal);
  if (phase === 'over' || phase === 'broke') {
    const rebuy = isOutOfChips && setup ? buyInOf(setup) : null;
    return { kind: 'over', marks: marksOf(hand, session), isReviewing: session.review === null, rebuy, onward: company && onwardIn(company) };
  }
  if (company && meIn(company)?.place === 'away') return { kind: 'away' };
  // The hand is ahead of the picture: once nobody has to act in it, there is nothing left to prepare.
  if (hand.toAct >= 0 && canBeAsked(view)) return { kind: 'wait', price: priceOn(view), queued };
  return { kind: 'watch', folded: view.seats[HERO].folded, chance: runout?.[HERO] ?? null };
}

/* ------------------------------------------------------------------ */
/* Deciding ahead                                                      */
/* ------------------------------------------------------------------ */

interface QueueOption {
  readonly queued: Queued;
  readonly words: string;
  /** Printed after the words. */
  readonly amount: Cents | null;
}

/** The three things the player can decide while others are acting. */
export const queueOptions = (price: Cents): readonly QueueOption[] => [
  { queued: { kind: 'check-fold' }, words: 'Check/Fold', amount: null },
  price > 0 ? { queued: { kind: 'call', price }, words: 'Call', amount: price } : { queued: { kind: 'check' }, words: 'Check', amount: null },
  { queued: { kind: 'call-any' }, words: 'Call any', amount: null },
];

export const isQueued = (option: Queued, queued: Queued | null): boolean =>
  option.kind === queued?.kind && (option.kind !== 'call' || queued.kind !== 'call' || option.price === queued.price);
