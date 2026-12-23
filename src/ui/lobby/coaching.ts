/** One thing to think about at the table today: the most expensive habit, or a rule of thumb while there are too few hands to know one. */
import { progress } from '@/coach/progress';
import type { HandSummary } from '@/coach/types';

export interface Coaching {
  readonly kind: 'focus' | 'tip';
  readonly title: string;
  readonly text: string;
}

const TIPS: readonly Omit<Coaching, 'kind'>[] = [
  { title: 'Play fewer hands', text: 'At a table of six about one hand in four is worth playing. Folding the rest costs very little.' },
  { title: 'Raise or fold', text: 'If a hand is good enough to be the first one in, raise it to two and a half big blinds. If not, let it go.' },
  { title: 'Sit last, play more', text: 'Whoever acts last sees what the others do first. If everybody folds to you on the button, raise twice as many hands as in the first seat.' },
  { title: 'Look at the price', text: 'A bet of half the pot asks for a win chance of 25%. A pair or a good draw usually has that.' },
  { title: 'Bet your good hands', text: 'Worse hands call more often than you think. With top pair or better, bet and let them pay.' },
  { title: 'Give every bet a reason', text: 'Before you bet, name the worse hands that call or the better ones that fold. If there are none, check.' },
  { title: 'Judge the play, not the result', text: 'Aces lose one time in five against a single hand. A good fold stays good, whatever the next card was.' },
];

/** Changes at midnight, where the player is. */
export function tipOf(now: Date): Coaching {
  const day = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86_400_000);
  return { kind: 'tip', ...TIPS[day % TIPS.length] };
}

/** The numbers behind it say the rest. */
const firstSentence = (text: string): string => /^.*?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;

const known = new WeakMap<readonly HandSummary[], Coaching | null>();

/** Whether these hands have been read before, so that `focusOf` answers at once. */
export const isKnown = (hands: readonly HandSummary[]): boolean => known.has(hands);

/** The most expensive leak, or null. Worked out once for every state of the history: with thousands of hands it takes a moment. */
export function focusOf(hands: readonly HandSummary[]): Coaching | null {
  let focus = known.get(hands);
  if (focus === undefined) {
    const [leak] = progress(hands).leaks;
    focus = leak ? { kind: 'focus', title: leak.title, text: firstSentence(leak.tip) } : null;
    known.set(hands, focus);
  }
  return focus;
}
