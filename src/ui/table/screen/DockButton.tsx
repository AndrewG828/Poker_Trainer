import { useState } from 'react';
import type { CSSProperties } from 'react';
import { useHapticTap, type HapticKind } from '@/game/haptics';
import { useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { Button, cx, type ButtonProps } from '@/ui/kit';
import type { Guard } from './guard';
import { keepFocus, usePress, type PressedBy, type PressOptions } from './press';

export interface DockButtonProps extends Omit<ButtonProps, 'onClick' | 'href' | 'ref' | 'shape'>, PressOptions {
  readonly onPress: (by: PressedBy) => void;
  readonly guard: Guard;
  /** How long after a change the button takes no press, in ms. Default: the guard's own. */
  readonly wait?: number;
  readonly haptic?: HapticKind;
  /** Something happens by itself after this many ms. The light on the button runs out with them. */
  readonly timer?: number;
  /** When the light began, as `performance.now()`, if that was on another button in this place. */
  readonly timerFrom?: number;
}

/** Where a light goes on that has begun elsewhere. */
export function useTimerStyle(timer: number | undefined, from: number | undefined): CSSProperties | undefined {
  const [gone] = useState(() => (from === undefined ? 0 : Math.round(from - performance.now())));
  return timer ? ({ '--timer': `${timer}ms`, '--timer-at': `${gone}ms` } as CSSProperties) : undefined;
}

/** A button of the dock: it cannot be hit by accident, and it does not lose a press either. */
export function DockButton({ onPress, guard, wait, haptic = 'select', eager, timer, timerFrom, shortcut, className, ...rest }: DockButtonProps) {
  const hasKeys = useStore(settings, ({ keyboard }) => keyboard);
  const press = usePress((pressedAt, by) => guard.lets(pressedAt, wait) && onPress(by), { eager });
  const style = useTimerStyle(timer, timerFrom);
  return (
    <Button
      shape="concentric"
      ref={useHapticTap(haptic)}
      className={cx('dock-btn', className)}
      shortcut={hasKeys ? shortcut : undefined}
      data-timer={timer && ''}
      style={style}
      onMouseDown={keepFocus}
      {...press}
      {...rest}
    />
  );
}
