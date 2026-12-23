import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import type { ComponentPropsWithRef, MouseEvent, ReactNode, Ref } from 'react';
import { cx } from './cx';
import { Spinner } from './Progress';

export type ButtonVariant =
  /** White, dark label. One per screen. */
  | 'primary'
  /** Quiet fill for everything beside the primary action. */
  | 'tonal'
  /** Text only. */
  | 'plain'
  /** Deletes or gives up something. */
  | 'danger'
  /** The four actions at the table, in the colours the charts use. */
  | 'fold'
  | 'call'
  | 'raise'
  | 'allin';

export interface ButtonProps extends Omit<ComponentPropsWithRef<'button'>, 'children'> {
  readonly variant?: ButtonVariant;
  /** sm 34px, md 44px, lg 54px high. sm still reacts to touches within 44px. */
  readonly size?: 'sm' | 'md' | 'lg';
  /** concentric follows the corner of the glass panel the button sits on. Default capsule. */
  readonly shape?: 'capsule' | 'concentric';
  /** Fills the width of its container. */
  readonly block?: boolean;
  /** Shows a spinner in place of the label, keeps the size and ignores presses. */
  readonly loading?: boolean;
  readonly icon?: ReactNode;
  /** Number after the label: <Button amount="47.5">Raise to</Button>. It is never cut off, the words give way first. */
  readonly amount?: ReactNode;
  /** Second, smaller line. Of several parts only the last one stays where there is no room: ['11 bb', 'need 31%']. */
  readonly detail?: string | readonly string[];
  /** Key that does the same. Shown only on devices with a mouse. */
  readonly shortcut?: string;
  /** Turns the button into a link. */
  readonly href?: string;
  readonly children: ReactNode;
}

export function Button({
  variant = 'tonal',
  size = 'md',
  shape = 'capsule',
  block = false,
  loading = false,
  icon,
  amount,
  detail,
  shortcut,
  href,
  disabled,
  className,
  onClick,
  ref,
  children,
  ...rest
}: ButtonProps) {
  const press = loading ? swallow : onClick;
  const shared = {
    className: cx('k-btn', className),
    'data-variant': variant,
    'data-size': size,
    'data-shape': shape,
    'data-block': block || undefined,
    'aria-busy': loading || undefined,
    'aria-keyshortcuts': shortcut,
  };
  const body = (
    <>
      <span className="k-btn-body">
        {icon}
        <span className="k-btn-text">
          {amount === undefined ? <span className="k-btn-label">{children}</span> : <AmountLabel amount={amount}>{children}</AmountLabel>}{' '}
          {detail !== undefined && <Detail parts={typeof detail === 'string' ? [detail] : detail} />}
        </span>
        {shortcut && (
          <kbd className="k-btn-key" aria-hidden="true">
            {shortcut}
          </kbd>
        )}
      </span>
      {loading && (
        <span className="k-btn-spin">
          <Spinner size={size === 'sm' ? 16 : 20} />
        </span>
      )}
    </>
  );
  if (href !== undefined && !disabled) {
    return (
      <a href={href} ref={ref as unknown as Ref<HTMLAnchorElement>} {...shared} {...({ onClick: press, ...rest } as unknown as ComponentPropsWithRef<'a'>)}>
        {body}
      </a>
    );
  }
  // Not disabled while loading: a disabled button would lose the keyboard focus it has.
  return (
    <button type="button" ref={ref} disabled={disabled} aria-disabled={loading || undefined} onClick={press} {...shared} {...rest}>
      {body}
    </button>
  );
}

/** Stops the link or the form of a button that is still busy. */
const swallow = (e: MouseEvent) => e.preventDefault();

/**
 * "Raise to $1,250". Where it gets tight the last words leave, never a digit (components.css). Their box keeps the
 * room they needed, so what still shows would stand to the right of the middle: half of that room moves it back.
 */
function AmountLabel({ amount, children }: { readonly amount: ReactNode; readonly children: ReactNode }) {
  const label = useRef<HTMLSpanElement>(null);
  const words = useRef<HTMLSpanElement>(null);
  const number = useRef<HTMLSpanElement>(null);
  const centre = useCallback(() => {
    if (!label.current || !words.current || !number.current) return;
    const box = label.current.getBoundingClientRect();
    const text = document.createRange();
    text.selectNodeContents(words.current);
    const lines = [...(text.getClientRects?.() ?? [])]; // jsdom has none
    const shown = lines.find((line) => line.top < box.top + box.height / 2) ?? number.current.getBoundingClientRect();
    const unused = (shown.left - box.left) * (label.current.offsetWidth / box.width); // a sheet or a press may scale it
    label.current.style.translate = unused > 0.5 ? `${-unused / 2}px` : '';
  }, []);
  useLayoutEffect(centre); // every time, for the words and the amount may have changed
  useEffect(() => {
    const button = label.current?.closest('.k-btn');
    if (!button || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(centre);
    ro.observe(button);
    return () => ro.disconnect();
  }, [centre]);
  return (
    <span ref={label} className="k-btn-label" data-amount="">
      <span ref={words} className="k-btn-words">
        {children}
      </span>{' '}
      <span ref={number} className="num">
        {amount}
      </span>
    </span>
  );
}

function Detail({ parts }: { readonly parts: readonly string[] }) {
  return (
    <span className="k-btn-detail">
      {parts.map((part, i) => (
        <span key={i}>{i < parts.length - 1 ? `${part} · ` : part}</span>
      ))}
    </span>
  );
}
