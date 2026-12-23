/** The three questions everybody has before the flop, asked from a seat. */
import type { Line } from '@/brain/types';
import type { Setup } from './address';
import { type Pattern, patternOf } from './book';
import { isRaise, orderOf, raisesIn, waitingAfter } from './line';

export type Question = 'first' | 'raise' | 'reraise';

const folds = (n: number): string => 'f'.repeat(Math.max(0, n));

/** The button in the order of action. */
const buttonOf = (players: number): number => Math.max(0, players - 3);

/** The question a line asks, or null when somebody has only called so far. */
export function questionOf(line: Line): Question | null {
  const raises = raisesIn(line);
  if (raises > 1) return 'reraise';
  if (raises === 1) return 'raise';
  return line.includes('c') ? null : 'first';
}

/** Everybody folds to `hero`. */
export const firstIn = (hero: number): Pattern => folds(hero);
/** `raiser` raises and everybody else folds to `hero`. */
export const facingRaise = (raiser: number, hero: number): Pattern => `${folds(raiser)}R${folds(hero - raiser - 1)}`;
/** `hero` raises, `raiser` raises again, everybody else folds. */
export const facingReraise = (hero: number, raiser: number, players: number): Pattern =>
  `${facingRaise(hero, raiser)}R${folds(players - 1 - raiser)}`;

/**
 * Examples for a question, seen from the seat whose turn it is after `line`, the
 * best one first. Where the question makes no sense, such as opening from the big
 * blind, the seat next to it stands in.
 */
export function examplesFor(question: Question, { players }: Setup, line: Line): readonly Pattern[] {
  const order = orderOf(players);
  const last = players - 1;
  const button = buttonOf(players);
  const hero = Math.max(0, order.indexOf(waitingAfter(players, line)?.[0] ?? order[0]));
  const raiserNow = [...line.slice(0, players)].findIndex(isRaise);
  const raiser = raiserNow >= 0 && raiserNow < hero ? raiserNow : null;
  switch (question) {
    case 'first':
      // From the big blind: what the raiser raises with.
      return [firstIn(hero < last ? hero : (raiser ?? button))];
    case 'raise': {
      const seat = Math.max(1, hero);
      // The blinds meet the button most often, the others the seat before them.
      return [facingRaise(raiser ?? Math.min(seat - 1, button), seat)];
    }
    case 'reraise': {
      // From the big blind: what the raiser does when the big blind raises again.
      const seat = hero < last ? hero : (raiser ?? button);
      // Early raisers hear most from the button, the button and the small blind from the big blind.
      const usual = hero < button ? button : last;
      const others = Array.from({ length: last - seat }, (_, i) => seat + 1 + i);
      return [usual, ...others.filter((other) => other !== usual)].map((other) => facingReraise(seat, other, players));
    }
  }
}

/** The same situation at a table of another size: early seats come and go, the button and the blinds stay. */
export function moveTo(players: number, before: Setup, line: Line): Pattern {
  if ((players === 2) !== (before.players === 2)) {
    // Heads-up is a game of its own. The button is the one seat both have in common.
    const button = buttonOf(players);
    const question = questionOf(line);
    if (question === 'raise') return facingRaise(button, players - 1);
    return question === 'reraise' ? facingReraise(button, players - 1, players) : firstIn(button);
  }
  let pattern = folds(players - before.players) + patternOf(line);
  // The first folds belong to the seats that are gone.
  for (let gone = before.players - players; gone > 0; gone--) pattern = pattern.replace('f', '');
  return pattern;
}
