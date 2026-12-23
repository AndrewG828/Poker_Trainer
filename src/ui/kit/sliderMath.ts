/* sliderMath.ts : positions of a slider thumb, all as a share 0..1 of the travel. */

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Where the thumb is when its centre sits at `x`, with the centre travelling between half a thumb from either end. */
export function pointToValue(x: number, width: number, thumb: number): number {
  return width <= thumb ? 0 : clamp01((x - thumb / 2) / (width - thumb));
}

/**
 * Magnetic ticks: within `radius` px of a tick the value becomes exactly that tick.
 * Returns the nearest one when two are in reach. `tick` is its index, or -1.
 */
export function snapToTicks(value: number, ticks: readonly number[], travel: number, radius: number): { value: number; tick: number } {
  let tick = -1;
  let nearest = radius;
  ticks.forEach((t, i) => {
    const distance = Math.abs(t - value) * travel;
    if (distance <= nearest) {
      nearest = distance;
      tick = i;
    }
  });
  return { value: tick < 0 ? value : ticks[tick], tick };
}

/** Next tick in a direction, for Page Up and Page Down. The ends count as ticks. */
export function nextTick(value: number, ticks: readonly number[], direction: 1 | -1): number {
  const stops = [0, ...ticks, 1].filter((t) => (t - value) * direction > 1e-6);
  return direction > 0 ? Math.min(1, ...stops) : Math.max(0, ...stops);
}
