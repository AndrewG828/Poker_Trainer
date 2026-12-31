/**
 * Keeps a tap that was meant for what was here a moment ago from hitting what is
 * here now. What counts is when the finger came down, not when it was lifted.
 */
import { useLayoutEffect, useState } from 'react';

/** After the buttons have changed. */
const SETTLE_MS = 300;
/** "Next hand" appears where Call and Raise were: a double tap has to miss it. */
export const NEXT_HAND_MS = 600;

export interface Guard {
  /** The buttons have just changed. */
  changed(): void;
  /** False for a press that began before the change or too soon after it. */
  lets(pressedAt: number, wait?: number): boolean;
}

/** Times are those of `performance.now()`, which events carry as their `timeStamp`. */
export function createGuard(now: () => number = () => performance.now()): Guard {
  let since = -Infinity;
  return {
    changed() {
      since = now();
    },
    lets: (pressedAt, wait = SETTLE_MS) => pressedAt - since >= wait,
  };
}

/** For buttons that arrive together with the component, or with every new value of `buttons`. */
export function useGuard(buttons?: string): Guard {
  const [guard] = useState(() => createGuard());
  useLayoutEffect(() => guard.changed(), [guard, buttons]);
  return guard;
}
