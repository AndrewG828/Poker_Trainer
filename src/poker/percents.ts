/* percents.ts : the parts of one whole, in whole percents for example. Rounded one by one they would add up to 99 or 101. */

/** What a share may be off by after some arithmetic: 0.29 * 100 is a little less than 29. */
const DUST = 1e-9;

/**
 * Whole numbers in the proportions of `parts` that add up to `total`. Every part is rounded down, and what is missing
 * then goes to those that lost most by it. Of two that lost the same the first one gets it.
 */
export function apportion(parts: readonly number[], total: number): readonly number[] {
  const sum = parts.reduce((all, part) => all + part, 0);
  if (!(sum > 0)) return parts.map(() => 0);
  const exact = parts.map((part) => (part / sum) * total);
  const whole = exact.map((value) => Math.floor(value + DUST));
  const missing = total - whole.reduce((all, part) => all + part, 0);
  const lost = exact.map((value, i) => Math.round((value - whole[i]) / 1e-6));
  for (const i of [...parts.keys()].sort((a, b) => lost[b] - lost[a]).slice(0, missing)) whole[i]++;
  return whole;
}

/** Whole percents that add up to 100, for all parts of one whole. */
export const mixPercents = (shares: readonly number[]): readonly number[] => apportion(shares, 100);

/** A whole percent as text. As everywhere, what is not certain never reads as 0% or 100%: that takes the share itself and what it leaves. */
export const percentText = (percent: number, share: number, rest: number): string => (percent === 0 && share > DUST ? '<1%' : percent === 100 && rest > DUST ? '>99%' : `${percent}%`);

/** The same percents as text. */
export function formatMix(shares: readonly number[]): readonly string[] {
  const sum = shares.reduce((total, share) => total + share, 0);
  return mixPercents(shares).map((percent, i) => percentText(percent, shares[i], sum - shares[i]));
}
