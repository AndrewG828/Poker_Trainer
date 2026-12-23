/* counting.ts : numbers that run from one value to another. */

export interface CountOptions {
  readonly from: number;
  readonly to: number;
  /**
   * The smallest difference that is written. In between only whole steps are shown: less than that would be written like
   * an amount that nobody has, "<0.1" on the way to 0.
   */
  readonly step: number;
  /** ms before it begins. */
  readonly delay?: number;
  readonly ms: number;
}

/** Counts, quickly at first and then slower and slower, and ends exactly at the goal. Returns what stops it early. */
export function countTo({ from, to, step, delay = 0, ms }: CountOptions, write: (value: number) => void): () => void {
  const stepsIn = (value: number): number => Math.round(value / step);
  const start = performance.now() + delay;
  let frame = requestAnimationFrame(function next(now) {
    const t = Math.min(1, (now - start) / ms);
    if (t > 0) {
      const steps = stepsIn(from + (to - from) * (1 - (1 - t) ** 3));
      write(t === 1 || steps === stepsIn(to) ? to : steps === stepsIn(from) ? from : steps * step);
    }
    if (t < 1) frame = requestAnimationFrame(next);
  });
  return () => cancelAnimationFrame(frame);
}
