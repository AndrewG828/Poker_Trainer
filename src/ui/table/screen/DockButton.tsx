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
}

/** A button of the dock: it cannot be hit by accident, and it does not lose a press either. */
export function DockButton({ onPress, guard, wait, haptic = 'select', eager, timer, shortcut, className, ...rest }: DockButtonProps) {
  const hasKeys = useStore(settings, ({ keyboard }) => keyboard);
  const press = usePress((pressedAt, by) => guard.lets(pressedAt, wait) && onPress(by), { eager });
  return (
    <Button
      shape="concentric"
      ref={useHapticTap(haptic)}
      className={cx('dock-btn', className)}
      shortcut={hasKeys ? shortcut : undefined}
      data-timer={timer && ''}
      style={timer ? ({ '--timer': `${timer}ms` } as CSSProperties) : undefined}
      onMouseDown={keepFocus}
      {...press}
      {...rest}
    />
  );
}
