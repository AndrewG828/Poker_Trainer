/**
 * Counts how often something was done, next to how often balanced play does it
 * with the very same hands. Because the target follows the cards, somebody who
 * plays balanced meets it whatever is dealt.
 */

export interface Tally {
  readonly chances: number;
  readonly did: number;
  /** What balanced play would have reached on average, and how far chance can carry it. */
  readonly expected: number;
  readonly variance: number;
}

/** A tally that grows chance by chance, so that one look at every hand is enough for any number of them. */
export class Count implements Tally {
  chances = 0;
  did = 0;
  expected = 0;
  variance = 0;

  /** One chance to do it. */
  add(did: boolean): void {
    this.chances += 1;
    if (did) this.did += 1;
  }

  /** How often balanced play does it there. Asked more than once when a hand gave the chance more than once. */
  expect(freq: number): void {
    this.expected += freq;
    this.variance += freq * (1 - freq);
  }
}

/** Fewer chances than this say nothing. */
export const ENOUGH = 30;
/** Standard deviations from the target that chance alone rarely explains. */
export const CLEAR = 2;

export const rate = (t: Tally): number => (t.chances > 0 ? t.did / t.chances : 0);
export const target = (t: Tally): number => (t.chances > 0 ? t.expected / t.chances : 0);

/**
 * 1: too often, -1: too rarely, 0: close, or too early to say. `sigmas` is how
 * far chance has to be ruled out. The more things are looked at, and the more
 * often, the higher it has to be: at 2, one balanced player in twenty stands
 * out in any single count.
 */
export function deviation(t: Tally, minGap: number, sigmas: number = CLEAR): -1 | 0 | 1 {
  const extra = t.did - t.expected;
  const isClear = Math.abs(extra) >= sigmas * Math.sqrt(t.variance + 0.25);
  if (t.chances < ENOUGH || !isClear || Math.abs(extra) < minGap * t.chances) return 0;
  return extra > 0 ? 1 : -1;
}
