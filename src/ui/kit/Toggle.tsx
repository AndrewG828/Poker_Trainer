import type { ComponentPropsWithRef } from 'react';
import { cx } from './cx';

export interface ToggleProps extends Omit<ComponentPropsWithRef<'input'>, 'onChange' | 'type' | 'size'> {
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
  /** Leave it out inside a ToggleRow, where the row's title is the label. */
  readonly label?: string;
}

/**
 * An on/off switch. The real control is a native switch that lies invisibly on top of the drawing: on iPhone a
 * tap on it gives the system's haptic tick, but only while it keeps its native appearance.
 */
export function Toggle({ checked, onChange, label, className, ...rest }: ToggleProps) {
  return (
    <span className={cx('k-toggle', className)}>
      <input
        type="checkbox"
        role="switch"
        {...{ switch: '' }}
        checked={checked}
        aria-label={label}
        onChange={(e) => onChange(e.currentTarget.checked)}
        {...rest}
      />
      <span className="k-toggle-track" aria-hidden="true" />
      <span className="k-toggle-thumb" aria-hidden="true" />
    </span>
  );
}
