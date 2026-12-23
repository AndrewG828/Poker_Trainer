/** The same decision against the players who are really there. */
import type { DecisionFacts } from '@/brain/types';
import { withSoundCalls } from './facts';

/**
 * The facts with the numbers that hold against these very opponents, so that
 * everything that judges balanced play can judge this as well. Different are what
 * the options are worth, how often the best answer takes them, what follows a bet,
 * and the hero's win chance. Ranges and all that is told about them stay those of
 * balanced play: they say nothing about these players.
 *
 * Null where everybody plays balanced, or where nobody has worked it out.
 */
export function asTheyPlay(facts: DecisionFacts): DecisionFacts | null {
  const { reads, options, tier } = facts;
  if (!reads || tier === 'none' || options.length < 2 || reads.options.length !== options.length) return null;
  return withSoundCalls({ ...facts, equity: reads.equity, options: options.map((o, i) => ({ ...o, ...reads.options[i] })) });
}
