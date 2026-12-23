/* motion.ts : easing curves, sampled springs, and the one question every animation has to ask first. */

/** Movement is unwanted: the app's own setting decides first, then the system's. */
export function prefersStill(): boolean {
  const choice = document.documentElement.dataset.motion;
  if (choice === 'reduced') return true;
  if (choice === 'full') return false;
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The curves of DESIGN.md §5. All stay inside 0..1, so Safari can run them off the main thread. */
export const EASE = {
  move: 'cubic-bezier(.22,.8,.24,1)',
  chips: 'cubic-bezier(.33,1,.68,1)',
  exit: 'cubic-bezier(.4,0,1,1)',
} as const;

/** Length of the cross-fade that replaces every movement when motion is reduced. */
export const FADE_MS = 150;

export interface SpringOptions {
  /** Seconds, as in SwiftUI. */
  readonly duration?: number;
  /** 0 = no overshoot, 0.15 = small things, 0.3 = large things. */
  readonly bounce?: number;
  readonly knots?: number;
}

/**
 * A spring as Web Animations keyframes: `el.animate(...springFrames([0, 0], [200, -100], ([x, y]) => `translate(${x}px,${y}px)`))`.
 * CSS linear() would run on the main thread in Safari up to and including 27.3; plain transform keyframes do not.
 */
export function springFrames(
  from: readonly number[],
  to: readonly number[],
  transform: (at: number[]) => string,
  { duration = 0.4, bounce = 0.15, knots = 16 }: SpringOptions = {},
): [Keyframe[], { duration: number; fill: 'backwards' }] {
  const settle = duration * (bounce <= 0 ? 1.35 : 1.3); // settled to under 0.3%
  const frames = Array.from({ length: knots + 1 }, (_, i) => {
    const offset = (i / knots) ** 1.35; // more samples where the curve bends most
    const k = i === knots ? 1 : springAt(offset * settle, duration, bounce);
    return { offset, transform: transform(from.map((a, j) => a + (to[j] - a) * k)), easing: 'linear' };
  });
  return [frames, { duration: settle * 1000, fill: 'backwards' }];
}

/** Position of a spring that starts at 0 and settles at 1, after `t` seconds. */
export function springAt(t: number, duration: number, bounce: number): number {
  const w = (2 * Math.PI) / duration;
  const damping = 1 - bounce;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + w * t);
  const wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w) / wd) * Math.sin(wd * t));
}
