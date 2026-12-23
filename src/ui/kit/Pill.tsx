import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from './cx';
import { Glass } from './Glass';

export interface PillProps extends Omit<ComponentPropsWithRef<'button'>, 'children'> {
  /** glass floats over content (44px high), fill sits on the page or on a panel (36px high). */
  readonly surface?: 'glass' | 'fill';
  /** For filters and presets. Setting it, true or false, makes the pill a toggle button. */
  readonly selected?: boolean;
  readonly icon?: ReactNode;
  readonly k?: number;
  readonly children: ReactNode;
}

/** A capsule with a short text. It is a button only when it has something to do: onClick, or a popover to open. */
export function Pill({ surface = 'fill', selected, icon, k, className, onClick, type = 'button', ref, children, ...rest }: PillProps) {
  const pressable = onClick !== undefined || rest.popoverTarget !== undefined;
  const classes = cx('k-pill', className);
  const content = (
    <>
      {icon}
      <span className="k-pill-text">{children}</span>
    </>
  );
  const button = { type, onClick, 'aria-pressed': selected, ref, ...rest } as const;
  const text = rest as ComponentPropsWithRef<'span'>;
  if (surface === 'glass') {
    return pressable ? (
      <Glass as="button" capsule interactive k={k} className={classes} {...button}>
        {content}
      </Glass>
    ) : (
      <Glass as="span" capsule k={k} className={classes} {...text}>
        {content}
      </Glass>
    );
  }
  return pressable ? (
    <button className={classes} data-surface="fill" {...button}>
      {content}
    </button>
  ) : (
    <span className={classes} data-surface="fill" data-selected={selected || undefined} {...text}>
      {content}
    </span>
  );
}
