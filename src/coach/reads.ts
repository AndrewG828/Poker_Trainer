/** The same decision against the players who are really there. */
import type { DecisionFacts, ReadFacts } from '@/brain/types';
import { addedBy, withSoundCalls } from './facts';
import { EAGER, LOOSE, TIGHT } from './people';

/**
 * Numbers move against a habit as well: whoever bets with everything has more to
 * give up. But hardly this far. Measured on the bots as they really play were up to 17 points.
 */
const AGAINST_HABIT = 0.25;
/** The most that habits do to a win chance, whichever way. Measured were up to 38 points. */
const TOO_FAR = 0.4;
const MOST_SHIFT_BB = 6;
const MOST_SHIFT_OF_POT = 0.7;
/** With more folds than this hardly anybody calls, and what they call with means nothing. */
const NEARLY_ALWAYS = 0.97;

function shiftsTooMuch(facts: DecisionFacts, reads: ReadFacts): boolean {
  const { street, pot, toCall, bb, options } = facts;
  if (street > 0) return false;
  return options.some((option, i) => {
    const onceCalled = pot + 2 * addedBy(facts, option) - toCall;
    return Math.abs(reads.options[i].ev - option.ev) > Math.max(MOST_SHIFT_BB * bb, MOST_SHIFT_OF_POT * onceCalled);
  });
}

/**
 * Habits push the numbers their own way. Whoever plays on with too many hands does
 * not fold far more often than balanced play, or call only with far better hands,
 * and whoever waits for good ones does not suddenly bluff. Where the numbers say so,
 * the calculation has lost track of what these players can hold. That is worked out
 * from street to street, so one error spoils everything that follows.
 */
function isBelievable(facts: DecisionFacts, reads: ReadFacts): boolean {
  const { equity, bettor, options } = facts;
  const { players } = reads;
  const [isLoose, isTight] = [LOOSE, TIGHT].map((styles) => players.every(({ style }) => styles.has(style)));
  const chance = reads.equity - equity;
  const style = players.find(({ seat }) => seat === bettor)?.style;
  const againstBettor = !style ? 0 : EAGER.has(style) ? -chance : TIGHT.has(style) ? chance : 0;
  if (Math.abs(chance) > TOO_FAR || againstBettor > AGAINST_HABIT || shiftsTooMuch(facts, reads)) return false;

  return reads.options.every(({ response: now }, i) => {
    const usual = options[i].response;
    if (!now || !usual) return true;
    const isCalled = Math.max(now.fold, usual.fold) < NEARLY_ALWAYS;
    const whenCalled = isCalled ? now.equityWhenCalled - usual.equityWhenCalled : 0;
    if (isLoose) return now.fold - usual.fold <= AGAINST_HABIT && whenCalled >= -AGAINST_HABIT;
    return !isTight || whenCalled <= AGAINST_HABIT;
  });
}

/**
 * The facts with the numbers that hold against these very opponents, so that
 * everything that judges balanced play can judge this as well. Different are what
 * the options are worth, how often the best answer takes them, what follows a bet,
 * and the hero's win chance. Ranges and all that is told about them stay those of
 * balanced play: they say nothing about these players.
 *
 * Null where everybody plays balanced, where nobody has worked it out, and where
 * the result cannot be true.
 */
export function asTheyPlay(facts: DecisionFacts): DecisionFacts | null {
  const { reads, options, tier } = facts;
  if (!reads || tier === 'none' || options.length < 2 || reads.options.length !== options.length) return null;
  if (!isBelievable(facts, reads)) return null;
  return withSoundCalls({ ...facts, equity: reads.equity, options: options.map((o, i) => ({ ...o, ...reads.options[i] })) });
}
