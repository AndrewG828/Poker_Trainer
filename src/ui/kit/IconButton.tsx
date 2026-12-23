import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from './cx';
import { Glass } from './Glass';

export interface IconButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children' | 'aria-label'> {
  /** What the button does, for screen readers and as a tooltip. */
  readonly label: string;
  /** The icon. */
  readonly children: ReactNode;
  /** glass floats over content, fill sits on a panel or sheet, plain has no background at rest. */
  readonly surface?: 'glass' | 'fill' | 'plain';
  /** md is a 44px circle, sm a 32px circle that still reacts to touches within 44px. */
  readonly size?: 'md' | 'sm';
  /** Glass amount, see Glass. */
  readonly k?: number;
}

/** A round button with one icon. */
export function IconButton({ label, children, surface = 'glass', size = 'md', k, className, ...rest }: IconButtonProps) {
  const classes = cx('k-iconbtn', className);
  const shared = { type: 'button', 'aria-label': label, title: label, 'data-size': size, ...rest } as const;
  if (surface === 'glass') {
    return (
      <Glass as="button" capsule interactive k={k} className={classes} {...shared}>
        {children}
      </Glass>
    );
  }
  return (
    <button className={classes} data-surface={surface} {...shared}>
      {children}
    </button>
  );
}
