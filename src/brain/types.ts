/**
 * What the thinking part of the app promises to the rest of it.
 *
 * `Brain` has two implementations: the real one (WASM solver in two web
 * workers) and `createMockBrain` (instant, deterministic, for UI work and tests).
 */
import type { Action, ActionKind, Card, Cents, HandState, Hole, Position, Street } from '@/poker/types';

/* ------------------------------------------------------------------ */
/* Bots                                                                */
/* ------------------------------------------------------------------ */

/**
 * gto       balanced play, never adapts
 * adaptive  balanced play that leans, within limits, against what it has seen a player do
 * others    recognisable recreational styles, to practise against
 */
export type BotStyle = 'gto' | 'adaptive' | 'tag' | 'lag' | 'nit' | 'station' | 'maniac';

export interface SeatProfile {
  /** Same id as `SeatStart.id`. Player tendencies are remembered under this id. */
  readonly id: string;
  readonly style: BotStyle | 'human';
}

/** One line of a mixed strategy. `freq` is 0..1 and the lines of one strategy add up to 1. */
export interface Mix {
  readonly action: Action;
  readonly freq: number;
}

export interface BotDecision {
  readonly action: Action;
  /** The strategy the action was drawn from, for this exact hand. */
  readonly mix: readonly Mix[];
  readonly source: 'chart' | 'solver' | 'fallback';
  /** Time spent thinking, in ms. */
  readonly ms: number;
  /** Why the bot moved away from balanced play, if it did. */
  readonly lean: { readonly key: TendencyKey; readonly strength: number } | null;
}

/* ------------------------------------------------------------------ */
/* Player tendencies (what the adaptive bots know about you)           */
/* ------------------------------------------------------------------ */

export type TendencyKey =
  | 'pre.enter'
  | 'pre.raise'
  | 'pre.threebet'
  | 'pre.foldToThreebet'
  | 'flop.bet'
  | 'flop.fold'
  | 'flop.raise'
  | 'turn.bet'
  | 'turn.fold'
  | 'turn.raise'
  | 'river.bet'
  | 'river.fold'
  | 'river.raise';

export interface Tendency {
  readonly key: TendencyKey;
  /** Share of chances taken, 0..1. */
  readonly observed: number;
  /** What balanced play would have done in the very same spots, 0..1. */
  readonly expected: number;
  /** Number of chances seen. */
  readonly chances: number;
  /** How far the adaptive bots lean on it right now, 0..1. 0 = not enough evidence. */
  readonly lean: number;
}

/* ------------------------------------------------------------------ */
/* Review facts: numbers only, no opinions                             */
/* ------------------------------------------------------------------ */

/**
 * solver     two players, solved to a small error
 * multiway   three or more players: a good approximation, not an exact solution
 * estimate   simplified model
 * none       nothing to decide (forced or trivial)
 */
export type Tier = 'solver' | 'multiway' | 'estimate' | 'none';

export interface OptionFacts {
  readonly action: Action;
  /** True when this action puts the hero, or the last opponent who can call, all-in. */
  readonly allIn: boolean;
  /** How often balanced play picks this with this exact hand, 0..1. */
  readonly freq: number;
  /** Expected result in cents compared with folding now (fold = 0). */
  readonly ev: number;
  /** One standard error of `ev`, in cents. */
  readonly noise: number;
  /** How often balanced play picks this over the hero's whole range here, 0..1. */
  readonly rangeFreq: number;
  /** Bets and raises only: what happens next. Null for some that balanced play practically never makes. */
  readonly response: {
    /** Chance that everybody folds. */
    readonly fold: number;
    /** Hero's equity when at least one opponent calls or raises. */
    readonly equityWhenCalled: number;
    /** Hero's equity against the hands that fold. */
    readonly equityWhenFolded: number;
    /** Chance that somebody raises. */
    readonly raise: number;
  } | null;
}

/** Strength classes of a range on the current board, strongest first. */
export type RangeClass =
  | 'straight-flush'
  | 'quads'
  | 'full-house'
  | 'flush'
  | 'straight'
  | 'set'
  | 'trips'
  | 'two-pair'
  | 'overpair'
  | 'top-pair'
  | 'middle-pair'
  | 'weak-pair'
  | 'flush-draw'
  | 'straight-draw'
  | 'ace-high'
  | 'nothing';

export interface VillainFacts {
  readonly seat: number;
  readonly position: Position;
  readonly name: string;
  /**
   * 169 numbers 0..1 in grid order (row by row, ace first, suited hands above
   * the diagonal): how much of each starting hand is still in this range.
   */
  readonly grid: readonly number[];
  /** Weighted number of card combinations still possible. */
  readonly combos: number;
  /** Combinations as a share of all starting hands, 0..1. */
  readonly width: number;
  /** Share of this range the hero's hand is ahead of right now (ties count half). Preflop: raw equity. */
  readonly beaten: number;
  /** Postflop only. `share` adds up to 1. `beaten` is as above, within the class. */
  readonly classes: readonly { readonly key: RangeClass; readonly share: number; readonly beaten: number }[];
}

export type SpotKind =
  /** Nobody has put money in voluntarily yet. */
  | 'open'
  /** One or more players limped. */
  | 'vs-limp'
  /** Facing a single raise with no caller in between. */
  | 'vs-open'
  /** Facing a raise and at least one call. */
  | 'squeeze'
  | 'vs-3bet'
  | 'vs-4bet'
  | 'vs-5bet'
  /** Postflop. */
  | 'first-to-act'
  | 'checked-to'
  | 'vs-bet'
  | 'vs-raise';

/** One decision of the hero. */
export interface DecisionFacts {
  /** 0, 1, 2 … within the hand. */
  readonly index: number;
  /** Index into `HandState.events` of the hero's action (or `events.length` for a live hint). */
  readonly event: number;
  readonly street: Street;
  readonly board: readonly Card[];
  readonly hole: Hole;
  readonly position: Position;
  readonly spot: SpotKind;
  readonly bb: Cents;

  /**
   * Chips in the middle before the hero acts, live bets included, as far as the
   * hero can win them: of a bet larger than the hero's stack only the part that
   * can be matched counts.
   */
  readonly pot: Cents;
  /** Likewise only what is at stake: a call for less than the bet costs the hero's stack. */
  readonly toCall: Cents;
  /** Hero's chips behind before acting. */
  readonly stack: Cents;
  /** Most the hero can still win or lose: the smaller of the two stacks behind, against the deepest opponent. */
  readonly effective: Cents;
  /** Hero's chips already in the pot (all streets). */
  readonly invested: Cents;
  /** Stack-to-pot ratio at the start of the street. 0 preflop. */
  readonly spr: number;
  /** Opponents still in the hand. */
  readonly opponents: number;
  /** Players who still act after the hero on this street if the hero calls or checks. */
  readonly behind: number;
  /** Last to act on later streets against everyone left. */
  readonly inPosition: boolean;
  /** Hero made the last bet or raise on the previous street (postflop) or before this decision (preflop). */
  readonly initiative: boolean;
  /** Size of the bet the hero faces, as far as it can be matched, as a share of the pot before it. 0 when there is none. */
  readonly betFaced: number;
  /** Seat that made the bet, or -1. */
  readonly bettor: number;

  readonly tier: Tier;
  readonly options: readonly OptionFacts[];
  /** Index into `options` of what the hero did, or -1 for a live hint. */
  readonly chosen: number;

  /**
   * Hero's share of the pot at showdown against the opponents' ranges at this
   * moment, 0..1. Before the flop only opponents who came in by choice count, or
   * everybody as long as nobody has.
   */
  readonly equity: number;
  /** Hero's whole range against theirs, 0..1. 0.5 is even heads-up. */
  readonly rangeEquity: number;
  /** Share of each side's range with 80%+ equity. */
  readonly nuts: { readonly hero: number; readonly villain: number };
  /** Where this hand ranks in the hero's own range by equity: 0 = strongest, 1 = weakest. */
  readonly rank: number;

  /** Postflop facts about the next card; null on the river and preflop. */
  readonly next: {
    /** Unseen cards that put a hand which is behind clearly ahead. */
    readonly outs: number;
    /** Same as a share of all unseen cards. */
    readonly hit: number;
    /** For a hand that is ahead: chance that the next card lets a worse one get past it. */
    readonly danger: number;
    /** Share of unseen cards that change the board a lot. */
    readonly volatility: number;
  } | null;

  /** How much more the hero's cards remove from one part of the main opponent's range than from the rest, in points 0..1. */
  readonly blockers: { readonly value: number; readonly bluffs: number };

  /** 169 numbers 0..1: the hero's own range here, as the opponents see it. */
  readonly rangeGrid: readonly number[];
  /** Per option, 169 numbers 0..1: share of that starting hand which takes the option. */
  readonly strategyGrid: readonly (readonly number[])[];

  readonly villains: readonly VillainFacts[];

  /** True when the hero's equity is against a bot whose real style differs from balanced play. */
  readonly offPolicy: boolean;
  /** The same decision against the players as they really are. Only with `offPolicy`, and only if there was time to work it out. */
  readonly reads?: ReadFacts | null;
}

/**
 * What a decision is worth against these very opponents. Everything else in
 * `DecisionFacts` assumes balanced play and so holds against anybody; this takes
 * their style for granted, as if the hero had watched them for years. Nobody's
 * cards go into it.
 */
export interface ReadFacts {
  /** The opponents still in the hand who play their own way. */
  readonly players: readonly { readonly seat: number; readonly style: BotStyle }[];
  /** In the order of `DecisionFacts.options`. */
  readonly options: readonly ReadOption[];
  /** The hero's share of the pot against what they hold here, given how they play. As `DecisionFacts.equity`. */
  readonly equity: number;
}

export interface ReadOption {
  /** How often the best answer to these players picks this with the hero's hand, 0..1. */
  readonly freq: number;
  /** Expected result in cents compared with folding now, if the hero goes on to make the most of how they play. */
  readonly ev: number;
  /** One standard error of `ev`, in cents. */
  readonly noise: number;
  /** As in `OptionFacts`, with the answers these players give. */
  readonly response: OptionFacts['response'];
}

/** Win chances of the hero after each street, for the luck view. Hindsight only. */
export interface LuckPoint {
  readonly street: Street;
  readonly board: readonly Card[];
  /** Hero's equity against the opponents' ranges. */
  readonly vsRange: number | null;
  /** Hero's equity against the cards the live opponents really held. */
  readonly vsCards: number | null;
  /** Pot at the start of the street (preflop: the blinds). */
  readonly pot: Cents;
}

export interface HandFacts {
  readonly handId: string;
  readonly decisions: readonly DecisionFacts[];
  readonly luck: readonly LuckPoint[];
  /**
   * If the hero was all-in with cards to come and nobody could bet any more:
   * what the hand was worth on average from that point, net of everything
   * invested. Otherwise null.
   */
  readonly allInEv: { readonly street: Street; readonly equity: number; readonly net: Cents } | null;
}

/* ------------------------------------------------------------------ */
/* Charts                                                              */
/* ------------------------------------------------------------------ */

/** Preflop line so far, one letter per action from the first player to act: f(old), c(all or limp), r(aise), a(ll-in). */
export type Line = string;

export interface ChartNode {
  readonly players: number;
  readonly depth: number;
  readonly line: Line;
  /** Who acts. Null when the line is over (everyone folded, or the flop comes). */
  readonly position: Position | null;
  readonly actions: readonly {
    readonly kind: ActionKind;
    /** Total commitment in big blinds. */
    readonly toBb: number;
    readonly allIn: boolean;
    /** Letter to append to `line`. */
    readonly token: 'f' | 'c' | 'r' | 'a';
  }[];
  /** [action][169], 0..1. */
  readonly freq: readonly (readonly number[])[];
  /** [action][169] in big blinds compared with folding. */
  readonly ev: readonly (readonly number[])[];
  /** [169] how much of each starting hand gets here, 0..1. */
  readonly reach: readonly number[];
  /** Share of each action over the whole range. */
  readonly total: readonly number[];
}

export interface ChartIndex {
  /** Table sizes with charts. */
  readonly players: readonly number[];
  /** Stack depths in big blinds with charts, ascending. */
  readonly depths: readonly number[];
}

/* ------------------------------------------------------------------ */
/* The interface                                                       */
/* ------------------------------------------------------------------ */

export interface Equity {
  /** Share of the pot, ties split. */
  readonly equity: number;
  readonly win: number;
  readonly tie: number;
}

export interface BrainStatus {
  readonly ready: boolean;
  /** 0..1 while loading. */
  readonly progress: number;
  readonly error: string | null;
}

/** What decides which preflop chart is needed first. */
export interface BrainTable {
  readonly players: number;
  /** Stacks in big blinds. */
  readonly depth: number;
}

export interface Brain {
  /**
   * Loads the engine and the charts, first what `table` needs. Resolves when a
   * hand can be played, the other charts follow by themselves. Can be called again.
   */
  init(onStatus?: (s: BrainStatus) => void, table?: BrainTable): Promise<void>;

  /**
   * Shows the brain the public state of the hand. Call it once after the hand
   * is created and again after every change. The part that plays for the bots
   * gets public information only (`publicPart`), never anybody's hole cards.
   * Bots learn from the hand unless `counts` is false, as for practice and for a
   * hand they have learned from before.
   */
  sync(state: HandState, seats: readonly SeatProfile[], counts?: boolean): void;
  /** `sync` for one part alone. At a table with friends the bots play on the device that deals, and the coach watches on every device. */
  syncBots(state: HandState, seats: readonly SeatProfile[], counts?: boolean): void;
  syncCoach(state: HandState, seats: readonly SeatProfile[]): void;

  /** Decides for the bot in seat `state.toAct`. The bots have to know the hand from `sync` or `syncBots`. */
  decide(state: HandState): Promise<BotDecision>;

  /** Chances with all cards known (all-in run-outs, hindsight). Exact from the flop on, very close before it. */
  equity(holes: readonly Hole[], board: readonly Card[]): Promise<readonly Equity[]>;

  /** What balanced play thinks about the hero's decision right now. */
  hint(state: HandState): Promise<DecisionFacts>;

  /**
   * Analyses the hero's decisions in this hand so far. `onDecision` is called as
   * each one is done, not necessarily in order. Usually asked when the hand is
   * over; during the hand it tells what the last decision was worth. Asking
   * again about the same hand rejects the answer that is still open. `seats` says
   * who the players are in a hand that was never shown with `sync`.
   */
  review(
    state: HandState,
    onDecision?: (d: DecisionFacts, done: number, total: number) => void,
    seats?: readonly SeatProfile[],
  ): Promise<HandFacts>;

  chartIndex(): Promise<ChartIndex>;
  chart(players: number, depthBb: number, line: Line): Promise<ChartNode>;

  /** What the bots have noticed about a player. */
  tendencies(id: string): Promise<readonly Tendency[]>;
  /** Saves and restores everything the bots remember about players. */
  exportMemory(): Promise<string>;
  importMemory(json: string): Promise<void>;
  /** How strongly the adaptive bots use what they see: 0 = never, 1 = full. */
  setExploit(strength: number): void;

  dispose(): void;
}
