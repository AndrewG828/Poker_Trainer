/** What the adaptive bots know about the player, in plain words. */
import type { Tendency, TendencyKey } from '@/brain/types';

export type Strength = 'a little' | 'clearly' | 'strongly';

export interface Notice {
  readonly key: TendencyKey;
  readonly title: string;
  /** What the bots do about it. */
  readonly answer: string;
  readonly you: number;
  readonly balanced: number;
  readonly chances: number;
  readonly strength: Strength;
  /** 0..1 */
  readonly lean: number;
}

type Words = readonly [title: string, answer: string];

/** For each habit: more often than balanced play, and less often. */
const STREET = {
  bet: (street: string): readonly [Words, Words] => [
    [`You bet the ${street} more often`, 'They believe these bets less, and call or raise them more.'],
    [`You bet the ${street} less often`, 'When you do bet they give up more, and when you check they bet more themselves.'],
  ],
  fold: (street: string): readonly [Words, Words] => [
    [`You fold to ${street} bets more often`, 'They bluff you more there.'],
    [`You fold to ${street} bets less often`, 'They bluff you less there, and bet more of their good hands.'],
  ],
  raise: (street: string): readonly [Words, Words] => [
    [`You raise ${street} bets more often`, 'They give up less when you raise.'],
    [`You raise ${street} bets less often`, 'They bet more freely, and give up more when you do raise.'],
  ],
};

const HABITS: Readonly<Record<TendencyKey, readonly [Words, Words]>> = {
  'pre.enter': [
    ['You play more hands', 'They raise you with good hands, and bluff less before the flop.'],
    ['You play fewer hands', 'They raise more often to win your blinds.'],
  ],
  'pre.raise': [
    ['You open with more hands', 'They call and re-raise your opening raises more.'],
    ['You open with fewer hands', 'They fold more when you open.'],
  ],
  'pre.threebet': [
    ['You re-raise more often before the flop', 'They hold on to more hands when you re-raise.'],
    ['You re-raise less often before the flop', 'They open more hands against you, and fold when you do re-raise.'],
  ],
  'pre.foldToThreebet': [
    ['You fold to re-raises more often', 'They re-raise you more.'],
    ['You fold to re-raises less often', 'They re-raise you with good hands, not as a bluff.'],
  ],
  'flop.bet': STREET.bet('flop'),
  'flop.fold': STREET.fold('flop'),
  'flop.raise': STREET.raise('flop'),
  'turn.bet': STREET.bet('turn'),
  'turn.fold': STREET.fold('turn'),
  'turn.raise': STREET.raise('turn'),
  'river.bet': STREET.bet('river'),
  'river.fold': STREET.fold('river'),
  'river.raise': STREET.raise('river'),
};

/** Below this the bots play as if they had not noticed. */
const LEAST_LEAN = 0.08;
/** Habits on one street count a little for the others, even where nothing was seen yet. Only what shows by itself is listed. */
const LEAST_GAP = 0.03;
const LEAST_CHANCES = 10;
const MOST = 5;

const strengthOf = (lean: number): Strength => (lean < 0.3 ? 'a little' : lean < 0.65 ? 'clearly' : 'strongly');

/** The habits the bots lean on, the strongest first. */
export function noticesOf(tendencies: readonly Tendency[]): readonly Notice[] {
  return tendencies
    .filter(({ observed, expected, chances, lean }) => lean >= LEAST_LEAN && chances >= LEAST_CHANCES && Math.abs(observed - expected) >= LEAST_GAP)
    .toSorted((a, b) => b.lean - a.lean)
    .slice(0, MOST)
    .map(({ key, observed, expected, chances, lean }) => {
      const [title, answer] = HABITS[key][observed > expected ? 0 : 1];
      return { key, title, answer, you: observed, balanced: expected, chances, strength: strengthOf(lean), lean };
    });
}
