/** Everything the app remembers between visits. */
import type { BotStyle } from '@/brain/types';
import type { HandReview, HandSummary, Level } from '@/coach/types';
import type { Action, Cents, HandConfig } from '@/poker/types';

export type Felt = 'emerald' | 'midnight' | 'graphite' | 'bordeaux';
export type Speed = 'relaxed' | 'normal' | 'fast' | 'turbo';

export interface Settings {
  /** Four suit colours (default) or the classic two. */
  readonly deck: 'four' | 'two';
  readonly felt: Felt;
  /** The Liquid Glass slider: 0 clear, 0.5 default, 1 tinted. */
  readonly glass: number;
  /** Opaque panels instead of glass. */
  readonly solid: boolean;
  readonly speed: Speed;
  readonly motion: 'system' | 'reduced' | 'full';
  readonly sound: boolean;
  /** 0..1 */
  readonly volume: number;
  readonly haptics: boolean;
  /** How amounts are shown at the table. */
  readonly units: 'bb' | 'money';
  readonly autoNext: boolean;
  /** Ask again in place before an all-in or a very large bet. */
  readonly confirmBig: boolean;
  /** Small verdict right after the hero acts. */
  readonly livePill: 'off' | 'mistakes' | 'every';
  /** When the review opens by itself: after hands with an inaccuracy or worse, or after every hand with a real decision. */
  readonly autoReview: 'off' | 'mistakes' | 'every';
  readonly level: Level;
  /** How strongly the adaptive bots exploit the player, 0..1. */
  readonly exploit: number;
  readonly keyboard: boolean;
}

export type OpponentMix =
  /** Balanced play in every seat. */
  | 'gto'
  /** Balanced play that adapts to the player. Default. */
  | 'adaptive'
  /** A few strong players and a few with clear habits. */
  | 'mixed'
  /** Mostly players with clear habits. */
  | 'friendly';

export interface TableSetup {
  /** 2 to 8, the hero included. */
  readonly players: number;
  readonly bb: Cents;
  /** Buy-in in big blinds. */
  readonly depth: number;
  readonly opponents: OpponentMix;
  /** Every hand starts with full stacks. Off: stacks carry over and short stacks are topped up. */
  readonly freshStacks: boolean;
}

export interface Bot {
  readonly id: string;
  readonly name: string;
  readonly style: BotStyle;
  /** Two colours for the avatar gradient. */
  readonly colors: readonly [string, string];
  /** One sentence shown when the seat is tapped. */
  readonly blurb: string;
}

export interface Bankroll {
  /** Money that is not on the table. */
  readonly balance: Cents;
  /** Free top-ups taken so far, and their sum. Kept apart so the graph stays honest. */
  readonly reloads: number;
  readonly reloaded: Cents;
}

/** Enough to rebuild a hand completely: the rules are deterministic. */
export interface HandScript {
  readonly config: HandConfig;
  readonly actions: readonly Action[];
}

/** What an opponent has done at a table so far. */
export interface SeenPlay {
  readonly hands: number;
  /** Hands with money put in before the flop by choice. */
  readonly entered: number;
  /** Hands raised before the flop. */
  readonly raised: number;
  /** Bets and raises after the flop, and calls after the flop. */
  readonly bets: number;
  readonly calls: number;
}

/** What has happened at a table since it was opened. */
export interface TableTotals {
  /** Won or lost by the player. */
  readonly net: Cents;
  /** What the player's decisions have cost, in big blinds. */
  readonly lossBb: number;
  /** Number of the last hand that is part of `lossBb`: the coach needs a moment longer than the money. */
  readonly rated: number;
  /** By the bot's id. */
  readonly seen: Readonly<Record<string, SeenPlay>>;
}

/** The table as it was left, so a session can be resumed. */
export interface SavedSession {
  readonly setup: TableSetup;
  readonly bots: readonly Bot[];
  /** Stacks between hands, by seat. */
  readonly stacks: readonly Cents[];
  readonly button: number;
  readonly handNumber: number;
  /** Total the hero has brought to this table. */
  readonly boughtIn: Cents;
  readonly hands: number;
  readonly startedAt: number;
  /** A hand in progress, or null between hands. */
  readonly script: HandScript | null;
  /** Missing when an older version has stored the table, or when they were damaged: the table is worth more than its statistics. */
  readonly totals?: TableTotals;
}

/** One stored hand. The summary stays for ever, script and review only for the most recent ones. */
export interface HandRecord {
  readonly summary: HandSummary;
  readonly script: HandScript;
  readonly bots: readonly Bot[];
  readonly review: HandReview | null;
  readonly leftEarly: boolean;
}

export interface BalancePoint {
  readonly time: number;
  /** Total worth: bankroll plus chips on the table, free top-ups taken out. */
  readonly worth: Cents;
}
