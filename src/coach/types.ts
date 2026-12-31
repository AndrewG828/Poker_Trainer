/**
 * The coach turns `DecisionFacts` (numbers from the solver) into a verdict and
 * plain words. It never invents a number: every figure it prints comes from the
 * facts or is computed from them.
 */
import type { DecisionFacts, LuckPoint, SpotKind } from '@/brain/types';
import type { Cents, Position, Street } from '@/poker/types';

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/** Words and strictness: beginner forgives small errors and avoids jargon. */
export type Level = 'beginner' | 'standard' | 'expert';

/** Fold, check/call, or bet/raise: the first thing that has to be right. */
export type ActionClass = 'fold' | 'passive' | 'aggressive';

export interface Verdict {
  readonly grade: Grade;
  /** What the decision cost on average, in cents. 0 when the difference is too small to matter. */
  readonly loss: Cents;
  readonly lossBb: number;
  /** Within the tolerance, or a regular part of the balanced mix. */
  readonly free: boolean;
  /** Balanced play (almost) never does this, but it costs nothing measurable. */
  readonly edge: boolean;
  /** Right idea, wrong size: a bet or raise of another size would have been fine. */
  readonly sizeOnly: boolean;
  /** Index into `facts.options` of the option with the highest expected value among those really played. */
  readonly best: number;
  /** Obvious spot (for example folding 72o under the gun). Left out of the accuracy score. */
  readonly trivial: boolean;
  /**
   * An error in balanced play, but right against the opponents who were really
   * there (see `ReadNote`), so it costs nothing. Missing in reviews of older versions.
   */
  readonly read?: boolean;
  readonly unsure?: boolean;
}

export type TermKey =
  | 'equity'
  | 'pot-odds'
  | 'realised-equity'
  | 'range'
  | 'range-advantage'
  | 'nut-advantage'
  | 'fold-equity'
  | 'mdf'
  | 'spr'
  | 'blockers'
  | 'implied-odds'
  | 'reverse-implied-odds'
  | 'value-bet'
  | 'bluff'
  | 'semi-bluff'
  | 'bluff-catcher'
  | 'protection'
  | 'pot-control'
  | 'continuation-bet'
  | 'three-bet'
  | 'squeeze'
  | 'overbet'
  | 'position'
  | 'ev'
  | 'mixed-strategy'
  | 'gto'
  | 'exploit'
  | 'variance'
  | 'cooler';

export interface Explanation {
  /** Template that produced the text, for example 'OVERFOLD'. */
  readonly id: string;
  /** At most six words, role then play: "Bluff-catcher: fold". */
  readonly headline: string;
  /** At most two sentences: the reason with its number, then what to do or what it cost. */
  readonly body: string;
  /** Further reasons for the full review, one sentence each, most important first. */
  readonly points: readonly string[];
  /** Glossary terms worth linking from this text. */
  readonly terms: readonly TermKey[];
}

/** The bar under the verdict: did the price or the fold chance justify the play? */
export type PriceBar =
  | {
      readonly kind: 'call';
      /** toCall / (pot + toCall) */
      readonly needed: number;
      /** Raw equity against the range that bets here. */
      readonly had: number;
      readonly span?: readonly [number, number];
      /** What the hand is really worth once later streets are played, as a share of the pot. Null where that says nothing. */
      readonly playsLike: number | null;
    }
  | {
      readonly kind: 'bet';
      /** Share of folds that makes this bet better than checking (0 when it wins anyway). */
      readonly foldsNeeded: number;
      readonly folds: number;
      readonly equityWhenCalled: number;
    };

/**
 * What the opponents' own way of playing makes of a decision: the part of the
 * advice that goes beyond balanced play.
 */
export interface ReadNote {
  /**
   * Index into `facts.options`: what earns most against these players. Where
   * nothing earns clearly more, it is what the hero did (for a hint: what balanced
   * play recommends), so `gainBb` is above 0 exactly where the two differ.
   */
  readonly best: number;
  /**
   * How much more that is worth against them than what the hero did (for a hint:
   * than what balanced play recommends), in big blinds. 0 if it is the same play
   * or the difference is too small to mean anything.
   */
  readonly gainBb: number;
  /** Whom it is about: "Otis", "Otis and Vera". */
  readonly who: string;
  /** At most six words: "Bet bigger", "Leave out the bluff". */
  readonly headline: string;
  /** At most two sentences: what these players do differently here, with its number, then what that is worth. */
  readonly body: string;
}

export interface ReviewedDecision {
  readonly facts: DecisionFacts;
  readonly verdict: Verdict;
  readonly text: Explanation;
  readonly price: PriceBar | null;
  /**
   * Null when nobody in the hand has a style of their own, when nobody could work
   * out what these players change (see `asTheyPlay`), and when there is nothing to
   * say about it. Missing in reviews of older versions.
   */
  readonly reads?: ReadNote | null;
}

export type OutcomeTone = 'good' | 'bad' | 'neutral';

export interface Outcome {
  readonly tone: OutcomeTone;
  /** "Bad beat", "Coin flip", "Clean", "Got there" … */
  readonly label: string;
  /** One sentence that keeps the result apart from the quality of the play. */
  readonly text: string;
}

export interface HandReview {
  readonly handId: string;
  readonly decisions: readonly ReviewedDecision[];
  /** The decision to open first: the most expensive one, otherwise the most instructive. -1 if there is none. */
  readonly focus: number;
  /** Sum of all losses. */
  readonly lossBb: number;
  readonly net: Cents;
  readonly outcome: Outcome;
  readonly luck: readonly LuckPoint[];
  /** Result minus expectation from the moment the hero was all-in, in cents. Null if that never happened. */
  readonly allInLuck: Cents | null;
}

/* ------------------------------------------------------------------ */
/* What is kept about every hand, for ever (small)                     */
/* ------------------------------------------------------------------ */

export interface DecisionSummary {
  readonly street: Street;
  readonly spot: SpotKind;
  readonly position: Position;
  readonly inPosition: boolean;
  readonly initiative: boolean;
  /** Bet faced as a share of the pot, 0 when none. */
  readonly betFaced: number;
  readonly did: ActionClass;
  /**
   * How often balanced play does each with this exact hand. Where only the read
   * of these very players decides, it is what the hero did, which is no habit then.
   */
  readonly gto: { readonly fold: number; readonly passive: number; readonly aggressive: number };
  readonly grade: Grade;
  readonly lossBb: number;
  readonly trivial: boolean;
  readonly templateId: string;
}

export interface HandFlags {
  /** Put money in voluntarily before the flop. */
  readonly vpip: boolean;
  /** Raised before the flop. */
  readonly pfr: boolean;
  /** null = no chance to do it in this hand. */
  readonly threeBet: boolean | null;
  readonly foldToThreeBet: boolean | null;
  readonly cbet: boolean | null;
  readonly foldToCbet: boolean | null;
  readonly sawFlop: boolean;
  readonly wentToShowdown: boolean;
  readonly wonShowdown: boolean;
  /** Bets and raises after the flop, and calls after the flop. */
  readonly aggressive: number;
  readonly calls: number;
}

export interface HandSummary {
  readonly id: string;
  /** Unix time in ms. */
  readonly time: number;
  readonly players: number;
  readonly position: Position;
  readonly bb: Cents;
  readonly net: Cents;
  /** `net` with all-in luck removed. */
  readonly expectedNet: Cents;
  readonly lossBb: number;
  /** "Ah Kd" style, for lists. */
  readonly hole: readonly [number, number];
  readonly board: readonly number[];
  readonly decisions: readonly DecisionSummary[];
  readonly flags: HandFlags;
  /** Replays from a decision do not count for money or statistics. */
  readonly practice: boolean;
  /** Played online with friends. The chips there are not from the bank, so the hand counts for the play and not for the money. */
  readonly friends?: boolean;
  readonly reviewed: boolean;
}

/* ------------------------------------------------------------------ */
/* Reports over many hands                                             */
/* ------------------------------------------------------------------ */

export interface StatLine {
  readonly key: string;
  readonly label: string;
  /** One line, plain words: what the number means. */
  readonly help: string;
  /** 0..1, or null without data. */
  readonly you: number | null;
  /** What balanced play would have done with the same cards in the same spots. */
  readonly target: number | null;
  readonly chances: number;
  /** Clear difference, small difference, or not enough hands to say. */
  readonly signal: 'too-high' | 'too-low' | 'fine' | 'unknown';
}

export interface Leak {
  readonly id: string;
  /** "Folding too much to flop bets" */
  readonly title: string;
  readonly detail: string;
  /** One concrete rule to try next session. */
  readonly tip: string;
  readonly chances: number;
  readonly you: number;
  readonly target: number;
  /** Estimated cost in big blinds per 100 hands. */
  readonly cost: number;
  readonly severity: 1 | 2 | 3;
}

export interface ProgressReport {
  readonly hands: number;
  readonly net: Cents;
  readonly expectedNet: Cents;
  /** Big blinds won per 100 hands. */
  readonly winRate: number;
  readonly expectedWinRate: number;
  /** Expected value given up per 100 hands, in big blinds. The headline number: lower is better. */
  readonly lossPer100: number;
  /** Decisions that were not trivial, and how many of them were best or good. */
  readonly decisions: number;
  readonly goodDecisions: number;
  readonly byGrade: Readonly<Record<Grade, number>>;
  readonly byStreet: readonly { readonly street: Street; readonly decisions: number; readonly lossBb: number }[];
  readonly byPosition: readonly { readonly position: Position; readonly hands: number; readonly net: Cents; readonly lossBb: number }[];
  readonly stats: readonly StatLine[];
  /** At most three, most expensive first. */
  readonly leaks: readonly Leak[];
}
