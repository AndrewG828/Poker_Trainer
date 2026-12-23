/** Which of several ways to say the same thing, in which tense, and how much of it. */
import type { DecisionFacts } from '@/brain/types';

/** FNV-1a over the cards, so that phrasing varies from hand to hand but never for the same one. */
export function cardHash({ hole, board }: DecisionFacts): number {
  const cards = [...hole].sort((a, b) => a - b).concat(board);
  return cards.reduce((hash, card) => Math.imul(hash ^ (card + 1), 0x01000193) >>> 0, 0x811c9dc5);
}

/** The high bits mix better than the low ones. */
export const choose = <T>(ways: readonly T[], hash: number): T => ways[(hash >>> 12) % ways.length];

/** More than this takes too long to read next to a hand. */
const MOST_WORDS = 40;

/** Both sentences, or only the first one where they get too long together. `finish` puts the last touch to either. */
export function brief(first: string, second: string, finish: (text: string) => string = (text) => text): string {
  const whole = finish(second ? `${first} ${second}` : first);
  return whole.split(/[ \u00a0]+/).length <= MOST_WORDS ? whole : finish(first);
}

/** The verbs a review puts into the past, and how they read while the decision is still open. */
const PRESENT: readonly (readonly [past: RegExp, present: string])[] = [
  [/\b(call|price) needed\b/gi, '$1 needs'],
  [/\b(you|and|but) needed\b/gi, '$1 need'],
  [/\b(you|and|still) had\b/gi, '$1 have'],
  [/\b(it) cost\b/gi, '$1 costs'],
  [/\basked\b/g, 'asks'],
  [/\bwas\b/g, 'is'],
];

/** A hint gives the same reasons as a review, but about something that has not happened yet. */
export const inTense = (text: string, { chosen }: DecisionFacts): string =>
  chosen < 0 ? PRESENT.reduce((now, [past, present]) => now.replace(past, present), text) : text;
