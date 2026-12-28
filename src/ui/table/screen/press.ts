/**
 * A press that counts when the finger is lifted inside the button, however long
 * or unsteady it was, and never twice. Sliding off the button takes it back.
 *
 * A plain click is not enough: on phones it is left out after a long press and
 * after a small slip of the thumb. So the lifted finger decides, and the click
 * that usually follows is only waited for because an iPhone ticks with it.
 */
import { useState } from 'react';
import type { MouseEvent, PointerEvent } from 'react';
import { useLatest } from '@/ui/kit';

/** A click that has not come by then will not come, in ms. */
const CLICK_COMES_MS = 50;
/** A click this soon after a press that was already dealt with belongs to it. */
const SAME_PRESS_MS = 500;
/** px a finger may be outside the button and still mean it. */
const EDGE = 6;

type Button = HTMLButtonElement;

export type PressedBy = 'pointer' | 'key';

interface PressHandlers {
  readonly onPointerDown: (e: PointerEvent<Button>) => void;
  readonly onPointerMove: (e: PointerEvent<Button>) => void;
  readonly onPointerUp: (e: PointerEvent<Button>) => void;
  readonly onPointerCancel: (e: PointerEvent<Button>) => void;
  readonly onPointerLeave: (e: PointerEvent<Button>) => void;
  readonly onClick: (e: MouseEvent<Button>) => void;
}

export interface PressOptions {
  /** For choices that can be taken back: they are made as soon as the finger comes down. */
  readonly eager?: boolean;
}

function isInside({ clientX: x, clientY: y, currentTarget }: PointerEvent<Button>): boolean {
  const box = currentTarget.getBoundingClientRect();
  return x >= box.left - EDGE && x <= box.right + EDGE && y >= box.top - EDGE && y <= box.bottom + EDGE;
}

/** `commit` gets the time at which the press began. A press without a pointer comes from a key, or from a screen reader. */
export function createPress(commit: (pressedAt: number, by: PressedBy) => void, { eager = false }: PressOptions = {}): PressHandlers {
  let held: { readonly id: number; readonly at: number } | null = null;
  let lifted: { readonly timer: ReturnType<typeof setTimeout>; readonly at: number } | null = null;
  let doneAt = -Infinity;

  const done = (at: number, now: number, by: PressedBy = 'pointer') => {
    doneAt = now;
    // After the event, not during it: what the browser still does with the tap needs the button to be there.
    setTimeout(() => commit(at, by), 0);
  };
  const letGo = (e: PointerEvent<Button>): number | null => {
    if (held?.id !== e.pointerId) return null;
    const { at } = held;
    held = null;
    delete e.currentTarget.dataset.slid;
    return at;
  };

  return {
    onPointerDown(e) {
      if (e.button !== 0 || e.currentTarget.matches(':disabled')) return;
      if (eager) done(e.timeStamp, e.timeStamp);
      else held = { id: e.pointerId, at: e.timeStamp };
    },
    onPointerMove(e) {
      if (held?.id === e.pointerId) e.currentTarget.toggleAttribute('data-slid', !isInside(e));
    },
    onPointerUp(e) {
      const at = letGo(e);
      if (at === null || !isInside(e)) return;
      const { timeStamp } = e;
      const timer = setTimeout(() => {
        lifted = null;
        done(at, timeStamp);
      }, CLICK_COMES_MS);
      lifted = { timer, at };
    },
    onPointerCancel: letGo,
    onPointerLeave: letGo, // only a mouse leaves while it is down, and it may be let go anywhere
    onClick(e) {
      if (lifted) {
        clearTimeout(lifted.timer);
        done(lifted.at, e.timeStamp);
        lifted = null;
      } else if (e.timeStamp - doneAt > SAME_PRESS_MS) {
        done(e.timeStamp, e.timeStamp, 'key');
      }
    },
  };
}

export function usePress(onPress: (pressedAt: number, by: PressedBy) => void, options?: PressOptions): PressHandlers {
  const latest = useLatest(onPress);
  const [handlers] = useState(() => createPress((at, by) => latest.current(at, by), options));
  return handlers;
}

/** For `onMouseDown`: a click leaves the focus where it is. Otherwise Space would press the last button once more instead of dealing the next hand. */
export const keepFocus = (e: MouseEvent): void => e.preventDefault();
