import type { Spot } from '../spot';
import type { ActionClass, TermKey } from '../types';

/** What a text already talks about, so that the further points do not repeat it. */
export type Topic =
  | 'price'
  | 'folds'
  | 'options'
  | 'range'
  | 'makeup'
  | 'blockers'
  | 'position'
  | 'stack'
  | 'next'
  | 'rank'
  | 'tier';

/**
 * One reason the coach can give: the play it argues for, the errors it explains,
 * a trigger that can be measured in the facts, and the words.
 *
 * Rules for the words: about 40 of them in two sentences (a third one is cut
 * off), every number from the facts, "about" in front of every average result,
 * about the play and never about the player. Beginner texts do without
 * technical terms.
 */
export interface Template {
  readonly id: string;
  /** Id when the text says why a decision was fine. Given where `id` names the error. */
  readonly goodId?: string;
  /** Kind of action the text argues for. Null when it takes no side or adapts to the best play. */
  readonly play: ActionClass | null;
  /** Errors this reason explains. */
  readonly fixes: readonly ActionClass[];
  /** Also used to say why a fine decision was fine, and for hints. */
  readonly praises: boolean;
  readonly when: (s: Spot) => boolean;
  /** At most six words, role then play. */
  readonly headline: (s: Spot) => string;
  /** Two or three ways to say it. */
  readonly body: (s: Spot) => readonly string[];
  readonly terms: readonly TermKey[];
  readonly topics: readonly Topic[];
}
