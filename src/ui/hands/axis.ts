/** Where the moments of a hand lie on its time line. */

/** Marks for decisions are 16px wide. Closer together than this, one would cover the other. */
const APART = 18;

export interface Axis {
  /** 0..1 */
  readonly place: (frame: number) => number;
  /** The moment nearest to a place. */
  readonly frameAt: (place: number) => number;
}

/**
 * Every moment gets the same room, except where decisions would be too close to each other: they are moved apart, and
 * the moments between them with them. `width` is the length of the line in px.
 */
export function axisOf(decisions: readonly number[], last: number, width: number): Axis {
  if (last <= 0) return { place: () => 0, frameAt: () => 0 };
  const frames = [...new Set([0, ...decisions, last])].sort((a, b) => a - b);
  const end = frames.length - 1;
  const apart = Math.min(APART / width, 1 / end);
  const places = frames.map((frame) => frame / last);
  // First to the right, and then back from the end as far as that was too much.
  for (let i = 1; i < end; i++) places[i] = Math.max(places[i], places[i - 1] + apart);
  for (let i = end - 1; i > 0; i--) places[i] = Math.min(places[i], places[i + 1] - apart);
  return { place: (frame) => between(frame, frames, places), frameAt: (place) => Math.round(between(place, places, frames)) };
}

/** Reads a value off a line through points that rise in both directions. */
function between(x: number, from: readonly number[], to: readonly number[]): number {
  const i = Math.min(from.length - 2, Math.max(0, from.findLastIndex((at) => at <= x)));
  const share = (x - from[i]) / (from[i + 1] - from[i]);
  return to[i] + Math.min(1, Math.max(0, share)) * (to[i + 1] - to[i]);
}
