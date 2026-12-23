import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cx } from './cx';
import { ChevronDownIcon, ChevronRightIcon, ChevronUpDownIcon } from './icons';
import { Toggle } from './Toggle';
import type { ToggleProps } from './Toggle';

export interface SectionProps {
  /** Heading above the group. */
  readonly title?: ReactNode;
  /** Small text or a plain button at the end of the heading line. */
  readonly trailing?: ReactNode;
  /** Explanation under the group. */
  readonly footer?: ReactNode;
  /** Off for content that brings its own surface, such as a grid of tiles. */
  readonly card?: boolean;
  /** Inner padding for free content. Rows bring their own. */
  readonly padded?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}

/** An inset group: heading, rounded surface, footnote. The building block of every scrolling screen. */
export function Section({ title, trailing, footer, card = true, padded = false, className, children }: SectionProps) {
  return (
    <section className={cx('k-section', className)}>
      {(title !== undefined || trailing !== undefined) && (
        <div className="k-section-head">
          <h2>{title}</h2>
          {trailing !== undefined && <div className="k-section-trailing">{trailing}</div>}
        </div>
      )}
      <div className={cx(card && 'k-card k-surface', padded && 'k-pad')}>{children}</div>
      {footer !== undefined && <p className="k-section-foot">{footer}</p>}
    </section>
  );
}

export interface RowProps extends Omit<ComponentPropsWithRef<'button'>, 'title' | 'value' | 'children' | 'type'> {
  readonly title: ReactNode;
  readonly subtitle?: ReactNode;
  /** Left of the text: an icon, avatar or badge. */
  readonly leading?: ReactNode;
  /** Right-aligned value in secondary text, or the choice so far in a row that opens a menu. */
  readonly value?: ReactNode;
  /** Anything else at the end: a switch, a badge. */
  readonly trailing?: ReactNode;
  readonly href?: string;
  /** What a press leads to: another page (the default for links), a menu over the page, or more of this row, below it. */
  readonly chevron?: boolean | 'menu' | 'fold';
  /** Radio-style mark at the end, for choosing one row out of a group. */
  readonly selected?: boolean;
  readonly danger?: boolean;
}

/**
 * One line of a list. It is a link with `href`, a button with `onClick` or as the trigger of a menu, plain text
 * otherwise. A row that opens in place is a button with `aria-expanded`; what it opens is up to the screen.
 */
export function Row({ title, subtitle, leading, value, trailing, href, onClick, chevron = href !== undefined, selected, danger, disabled, className, ...rest }: RowProps) {
  const shared = { ...rest, onClick: disabled ? undefined : onClick, className: cx('k-row', className), 'data-danger': danger || undefined, 'data-disabled': disabled || undefined };
  const body = (
    <>
      {leading !== undefined && <span className="k-row-leading">{leading}</span>}
      <span className="k-row-main">
        <span className="k-row-text">
          <span className="k-row-line">
            <span>{title}</span>
            {chevron === 'menu' ? (
              <span className="k-row-choice">
                {value}
                <ChevronUpDownIcon size={16} strokeWidth={2.85} />
              </span>
            ) : (
              value !== undefined && <span className="k-row-value num">{value}</span>
            )}
          </span>
          {subtitle !== undefined && <span className="k-row-subtitle">{subtitle}</span>}
        </span>
        {trailing}
        {selected !== undefined && <span className="k-row-check">{selected && <SelectedMark />}</span>}
        {chevron === true && <ChevronRightIcon size={16} className="k-row-chevron" />}
        {chevron === 'fold' && <ChevronDownIcon size={16} className="k-row-chevron" data-fold="" />}
      </span>
    </>
  );
  if (href !== undefined) {
    // Without an address a link cannot be followed or focused. It still says that it is one, and that it is off.
    const off = disabled ? { role: 'link', 'aria-disabled': true } : { href };
    return (
      <a {...off} {...(shared as unknown as ComponentPropsWithRef<'a'>)}>
        {body}
      </a>
    );
  }
  if (onClick || rest.popoverTarget !== undefined) {
    return (
      <button type="button" disabled={disabled} aria-pressed={selected} {...shared}>
        {body}
      </button>
    );
  }
  return <div {...(shared as unknown as ComponentPropsWithRef<'div'>)}>{body}</div>;
}

const SelectedMark = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4.9 12.9l4.7 4.7L19.1 7" />
  </svg>
);

export interface ToggleRowProps extends Pick<RowProps, 'title' | 'subtitle' | 'leading'>, Pick<ToggleProps, 'checked' | 'onChange' | 'disabled'> {}

/** A row with a switch. The whole row can be tapped. */
export function ToggleRow({ title, subtitle, leading, checked, onChange, disabled }: ToggleRowProps) {
  return (
    <label className="k-row" data-disabled={disabled || undefined}>
      {leading !== undefined && <span className="k-row-leading">{leading}</span>}
      <span className="k-row-main">
        <span className="k-row-text">
          <span>{title}</span>
          {subtitle !== undefined && <span className="k-row-subtitle">{subtitle}</span>}
        </span>
        <Toggle checked={checked} onChange={onChange} disabled={disabled} />
      </span>
    </label>
  );
}

export interface ControlRowProps extends ComponentPropsWithRef<'div'> {
  readonly label: ReactNode;
  readonly value?: ReactNode;
  readonly hint?: ReactNode;
}

/** A setting whose control needs the full width: a segmented control or a slider under its label. */
export function ControlRow({ label, value, hint, children, className, ...rest }: ControlRowProps) {
  return (
    <div className={cx('k-row k-control-row', className)} {...rest}>
      <div className="k-control-head">
        <span>{label}</span>
        {value !== undefined && <span className="k-row-value num">{value}</span>}
      </div>
      {children}
      {hint !== undefined && <p className="k-row-subtitle">{hint}</p>}
    </div>
  );
}
