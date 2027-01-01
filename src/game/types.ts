/**
 * The table session: deals hands, lets the bots act, paces the animation, waits
 * for the player and hands finished hands to the coach. The UI only renders
 * `SessionState` and calls the methods of `Session`.
 */
import type { BrainStatus, DecisionFacts, Equity } from '@/brain/types';
import type { HandReview, ReviewedDecision } from '@/coach/types';
import type { FriendsSetup, Place } from '@/online/protocol';
import type { Action, Cents, HandState, Legal, TableView } from '@/poker/types';
import type { Bot, SeenPlay, TableSetup } from '@/store/types';
import type { Pace } from './pacing';

export type { SeenPlay };

export type SessionPhase =
  /** No table open. */
  | 'closed'
  /** The engine is loading, or could not be loaded (`loading.error`). */
  | 'loading'
  /** Events are being shown. */
  | 'playing'
  /** A bot is thinking. */
  | 'thinking'
  /** The player has to act. */
  | 'your-turn'
  /** The hand is over, waiting for "Next hand". */
  | 'over'
  /** Like 'over', but the player has no chips left and must rebuy or leave. */
  | 'broke';

/** What the player wants to do as soon as it is their turn. */
export type Queued =
  | { readonly kind: 'check-fold' }
  | { readonly kind: 'check' }
  /** Only valid while the price stays exactly this. */
  | { readonly kind: 'call'; readonly price: Cents }
  | { readonly kind: 'call-any' };

/** Somebody at a table with friends, the player included. */
export interface Friend {
  readonly id: string;
  readonly name: string;
  readonly colors: Bot['colors'];
  readonly isBot: boolean;
  readonly isMe: boolean;
  /** Has opened the table, and deals. */
  readonly isHost: boolean;
  readonly place: Place;
  /** As far as it can be told without giving away how the hand on screen ends. */
  readonly chips: Cents;
  readonly net: Cents;
}

/** What is different when friends are at the table. */
export interface Company {
  readonly code: string;
  readonly setup: FriendsSetup;
  readonly people: readonly Friend[];
  /** The first hand was dealt. */
  readonly hasBegun: boolean;
  /** False while this device has lost the others, or while the one that deals is gone. Nothing can happen then. */
  readonly isConnected: boolean;
  readonly isHostHere: boolean;
  /** The connection is down only because nobody has done anything for a long time. Any tap brings it back. */
  readonly isAsleep: boolean;
  /** From the player's answer until the one that deals has taken it. */
  readonly isAnswering: boolean;
  /** The player has pressed "Next hand". */
  readonly isReady: boolean;
  /** Everybody else who still looks at the last hand. */
  readonly waitingFor: readonly string[];
  /** When the next hand is dealt whoever is ready, and when the player's time for this decision is over, as `performance.now()`. */
  readonly nextAt: number | null;
  readonly turnEndsAt: number | null;
  /** What the table has done in the player's place in this hand, because no answer came in time. */
  readonly playedFor: 'fold' | 'check' | null;
}

export interface SessionState {
  readonly phase: SessionPhase;
  /** Set in phase 'loading'. After an error `resume()` tries again. */
  readonly loading: BrainStatus | null;
  readonly setup: TableSetup | null;
  /** The bot in seat 1 comes first. */
  readonly bots: readonly Bot[];
  /** What each opponent has done at this table so far, by the bot's id. */
  readonly seen: Readonly<Record<string, SeenPlay>>;
  /** The hand as the rules know it. May be ahead of what is on screen. */
  readonly hand: HandState | null;
  /** What is on screen: the hand after the events shown so far. */
  readonly view: TableView | null;
  /** The times the table is played at right now: the player's speed, and faster once the player has folded. */
  readonly pace: Pace;
  /** Set in phase 'your-turn'. */
  readonly legal: Legal | null;
  readonly queued: Queued | null;
  /** Win chances of the shown hands during an all-in run-out, by seat. */
  readonly runout: Readonly<Record<number, Equity>> | null;
  /** The solver's view of the current decision, once the player asked for it. */
  readonly hint: { readonly loading: boolean; readonly facts: DecisionFacts | null } | null;
  /** Verdicts that are ready, by decision index. Filled while the hand is still running. */
  readonly live: readonly ReviewedDecision[];
  readonly review: HandReview | null;
  readonly reviewing: { readonly done: number; readonly total: number } | null;
  /** Playing on from an earlier decision of a finished hand: no money, no statistics. */
  readonly practice: { readonly decision: number } | null;
  /** The hand is over, and without new chips there is no next one. After practice only this tells, not the phase. */
  readonly isOutOfChips: boolean;
  /** Null at a table for one. */
  readonly company: Company | null;
  /** The hero folded and the rest is played fast. */
  readonly skipping: boolean;
  /** Totals since the table was opened. */
  readonly hands: number;
  readonly net: Cents;
}

export interface Session {
  get(): SessionState;
  subscribe(listener: () => void): () => void;

  /** Buys in and starts. Rejects, with a message for the player, when the bankroll does not cover the buy-in. */
  open(setup: TableSetup): Promise<void>;
  /** Continues the saved table exactly where it was left. */
  resume(): Promise<void>;
  /**
   * Cashes out into the bankroll and closes the table. In the middle of a hand
   * the player's cards are folded first: what is in the pot stays there.
   */
  leave(): void;
  /** Puts the table away as it is, so that another one can be played at. `resume` goes on with it. */
  park(): void;
  /**
   * Tells the bots what they knew about the player on earlier visits. They hear it once, whoever asks first, and a table
   * does it by itself. Only for pages that ask the bots without one. Loads the engine, and rejects if that fails.
   */
  remember(): Promise<void>;

  /** Ignored when it is not the player's turn. */
  act(action: Action): void;
  queue(q: Queued | null): void;
  /** Shows the rest of the current movement at once, or the rest of the hand once the player has folded. */
  skip(): void;
  /** Deals the next hand. Only in phase 'over'. */
  next(): void;
  hint(): void;
  /** Goes back to a decision of the finished hand and plays on from there, for practice. */
  retry(decision: number): void;
  /** Leaves practice and returns to the finished hand. */
  endPractice(): void;
  /** Between hands: fills the player's stack up to the full buy-in. False when the bankroll does not cover it. */
  rebuy(): boolean;
}
