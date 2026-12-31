/**
 * Shared vocabulary of the game. The brain, the coach, the store and the UI all
 * speak in these types, so change them here first and nowhere else.
 */

/**
 * `rank * 4 + suit`, 0..51.
 * rank 0 = deuce … 8 = ten, 9 = jack, 10 = queen, 11 = king, 12 = ace.
 * suit 0 = clubs, 1 = diamonds, 2 = hearts, 3 = spades.
 */
export type Card = number;

export type Hole = readonly [Card, Card];

/** Play money in whole cents. Always an integer. */
export type Cents = number;

/** 0 = preflop, 1 = flop, 2 = turn, 3 = river. */
export type Street = 0 | 1 | 2 | 3;

export type ActionKind = 'fold' | 'check' | 'call' | 'bet' | 'raise';

/**
 * `to` is the player's total commitment on the current street after acting.
 * For a fold or a check it is whatever the player already had in front of them.
 */
export interface Action {
  readonly kind: ActionKind;
  readonly to: Cents;
}

/** Position names count from the button backwards, so "CO" always has one player behind it. */
export type Position = 'BTN' | 'SB' | 'BB' | 'UTG' | '+1' | 'LJ' | 'HJ' | 'CO';

export interface SeatStart {
  /** 'hero' for the player, otherwise the bot's id. */
  readonly id: string;
  readonly name: string;
  /** Stack before the blinds go in. */
  readonly stack: Cents;
  readonly hole: Hole;
}

/** Everything that is fixed before the first action. A hand is fully determined by this plus the actions. */
export interface HandConfig {
  readonly id: string;
  /** 1, 2, 3 … within the session. */
  readonly number: number;
  /** Index into `seats`. Heads-up the button posts the small blind and acts first preflop. */
  readonly button: number;
  readonly sb: Cents;
  readonly bb: Cents;
  /** Bets and raises are multiples of this (bb / 10), except all-ins. */
  readonly chip: Cents;
  /** 2 to 8 seats, clockwise. Seat 0 is always the hero. */
  readonly seats: readonly SeatStart[];
  /** The five board cards, fixed in advance. */
  readonly runout: readonly [Card, Card, Card, Card, Card];
  /**
   * Seats whose cards this device was never told, because somebody else has dealt. The cards that stand there are only
   * placeholders for the rules, and so are board cards that never came: nothing may show them or count with them.
   */
  readonly hidden?: readonly number[];
}

/** True when everybody's cards are known, as in every hand that was dealt on this device. */
export const isOpen = ({ hidden = [] }: HandConfig): boolean => hidden.length === 0;

export interface PlayerState {
  /** Chips behind. */
  readonly stack: Cents;
  /** Chips in front of the player on this street. */
  readonly bet: Cents;
  /** Chips put in over the whole hand, including `bet`. Refunded chips are taken out again. */
  readonly total: Cents;
  readonly folded: boolean;
  /** No chips behind and still in the hand. */
  readonly allIn: boolean;
}

/**
 * The hand as a sequence of public events. The live table, the replayer and the
 * coach all work from this list.
 */
export type HandEvent =
  | { readonly t: 'post'; readonly seat: number; readonly blind: 'sb' | 'bb'; readonly amount: Cents }
  | {
      readonly t: 'action';
      readonly seat: number;
      readonly street: Street;
      readonly action: Action;
      /** Chips moved from the stack by this action. */
      readonly added: Cents;
      readonly allIn: boolean;
    }
  /** Bets are swept into the pot, then the cards fall. */
  | { readonly t: 'street'; readonly street: 1 | 2 | 3; readonly cards: readonly Card[] }
  /** The part of the last bet nobody could call goes back. */
  | { readonly t: 'refund'; readonly seat: number; readonly amount: Cents }
  /** Cards turned face up: before the run-out when everyone is all-in, otherwise at showdown. */
  | { readonly t: 'reveal'; readonly seat: number; readonly hole: Hole }
  | { readonly t: 'award'; readonly pot: PotResult }
  | { readonly t: 'end' };

export interface PotResult {
  readonly amount: Cents;
  /** Seats that could win this pot. */
  readonly eligible: readonly number[];
  readonly shares: readonly { readonly seat: number; readonly amount: Cents }[];
}

export interface HandResult {
  /** Profit or loss per seat. Adds up to exactly zero. */
  readonly net: readonly Cents[];
  /** True when at least two players turned their cards over. */
  readonly showdown: boolean;
  /** Seats that won at least part of a pot. */
  readonly winners: readonly number[];
  readonly pots: readonly PotResult[];
}

/** Immutable: `act` returns a new state. */
export interface HandState {
  readonly config: HandConfig;
  readonly street: Street;
  readonly board: readonly Card[];
  readonly players: readonly PlayerState[];
  /** Seat that must act now, or -1. */
  readonly toAct: number;
  /** Highest `bet` on this street. Before the flop at least the big blind, even if its owner could not post all of it. */
  readonly currentBet: Cents;
  /** Size of the last full bet or raise: the minimum increment for the next one. */
  readonly lastRaise: Cents;
  /** Bit per seat: has acted since the last full bet or raise. */
  readonly acted: number;
  /** Bit per seat: has acted at all on this street. */
  readonly ever: number;
  /** Everything in the middle, live bets included. */
  readonly pot: Cents;
  readonly events: readonly HandEvent[];
  readonly over: boolean;
  readonly result: HandResult | null;
}

export interface Legal {
  readonly seat: number;
  /** Chips it takes to call, never more than the stack. 0 when checking is possible. */
  readonly toCall: Cents;
  readonly fold: Action | null;
  readonly check: Action | null;
  readonly call: Action | null;
  /**
   * Null when the player may not bet or raise. `min` equals `max` when only an
   * all-in is left. `max` is capped at what the deepest opponent can match, so
   * `max` may put the opponent all-in rather than the player.
   */
  readonly raise: { readonly kind: 'bet' | 'raise'; readonly min: Cents; readonly max: Cents } | null;
}

export type HandCategory =
  | 'high-card'
  | 'pair'
  | 'two-pair'
  | 'trips'
  | 'straight'
  | 'flush'
  | 'full-house'
  | 'quads'
  | 'straight-flush';

export interface HandValue {
  /** Higher wins, equal ties. */
  readonly score: number;
  readonly category: HandCategory;
  /** The five cards that play, strongest group first. */
  readonly best: readonly Card[];
  /** "Two pair" */
  readonly short: string;
  /** "Two pair, kings and nines" */
  readonly long: string;
}

/* ------------------------------------------------------------------ */
/* What may be shown on screen after the first `cursor` events         */
/* ------------------------------------------------------------------ */

export interface SeatView {
  readonly seat: number;
  readonly id: string;
  readonly name: string;
  readonly position: Position;
  readonly stack: Cents;
  readonly bet: Cents;
  readonly folded: boolean;
  readonly allIn: boolean;
  /** Last thing the player did on this street; cleared when a new street starts. */
  readonly last: { readonly kind: ActionKind | 'sb' | 'bb'; readonly to: Cents } | null;
  /** Face-up cards. Null means face down (or folded, see `folded`). */
  readonly hole: Hole | null;
  /** Hand value once the cards are face up and at least three board cards are out. */
  readonly value: HandValue | null;
  /** Chips this seat has been awarded so far. */
  readonly won: Cents;
}

export interface TableView {
  readonly config: HandConfig;
  /** How many events have been applied. */
  readonly cursor: number;
  readonly street: Street;
  readonly board: readonly Card[];
  readonly seats: readonly SeatView[];
  /** Everything in the middle, live bets included. */
  readonly pot: Cents;
  /** The pot without the live bets still in front of the players. */
  readonly collected: Cents;
  /** Main pot first. More than one entry only when someone is all-in for less. */
  readonly pots: readonly { readonly amount: Cents; readonly eligible: readonly number[] }[];
  /** Seat whose turn it is after these events, or -1. */
  readonly toAct: number;
  readonly winners: readonly number[];
  /** Board and hole cards of the winning five, for highlighting. Empty without a showdown. */
  readonly winningCards: readonly Card[];
  readonly over: boolean;
}
