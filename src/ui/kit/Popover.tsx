import { cloneElement, useEffect, useId, useRef, useState } from 'react';
import type { CSSProperties, FocusEvent, KeyboardEvent, ReactElement, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { useGlass, useLatest, useLinger, useMergedRef } from './hooks';
import { CheckIcon } from './icons';
import { placePopover } from './place';
import type { PopoverAlign } from './place';
import { holdShield } from './shield';

interface TriggerProps {
  readonly popoverTarget?: string;
  readonly 'aria-haspopup'?: 'dialog' | 'menu';
  readonly 'aria-expanded'?: boolean;
}

export interface PopoverProps {
  /** The button that opens it. Any component that passes unknown props on to a <button> works. */
  readonly trigger: ReactElement<TriggerProps>;
  /** Name for screen readers. */
  readonly label: string;
  /** px; shrinks on narrow screens. */
  readonly width?: number;
  readonly align?: PopoverAlign;
  /** Called with a function that closes the popover. */
  readonly children: ReactNode | ((close: () => void) => ReactNode);
  readonly className?: string;
}

/**
 * A small glass panel that grows out of its trigger. The browser's popover does the hard part: it lies above
 * everything, closes on Escape and on a tap elsewhere, and gives the focus back. That tap does nothing else, see
 * shield.ts. It also closes when its trigger scrolls away under it, and when the focus moves on.
 */
export function Popover(props: PopoverProps) {
  return <PopoverBase role="dialog" {...props} />;
}

/** px the trigger may move before the panel no longer belongs to it. */
const ADRIFT = 8;

interface BaseProps extends PopoverProps {
  readonly role: 'dialog' | 'menu';
  /** Puts the focus where it belongs. Default: on the panel, so that screen readers read it. */
  readonly onOpen?: (panel: HTMLElement) => void;
  readonly onKeyDown?: (e: KeyboardEvent<HTMLElement>) => void;
}

function PopoverBase({ trigger, label, width = 280, align = 'auto', role, onOpen = (el) => el.focus({ preventScroll: true }), onKeyDown, children, className }: BaseProps) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const glass = useGlass<HTMLDivElement>();
  const ref = useMergedRef(glass, panel);
  const [open, setOpen] = useState(false);
  const filled = useLinger(open, 220);
  const [style, setStyle] = useState<CSSProperties>({});

  const anchor = useRef<DOMRect | null>(null);
  const close = () => panel.current?.hidePopover();
  const findButton = () => document.querySelector(`[popovertarget="${CSS.escape(id)}"]`);

  const place = () => {
    const button = findButton();
    if (!button) return;
    const { clientWidth, clientHeight } = document.documentElement;
    anchor.current = button.getBoundingClientRect();
    const at = placePopover(anchor.current, { width: clientWidth, height: clientHeight }, width, align);
    setStyle({
      left: at.left,
      width: at.width,
      top: at.top ?? 'auto',
      bottom: at.bottom ?? 'auto',
      '--pop-max': `${at.maxHeight}px`,
      '--ox': `${at.originX}px`,
      '--oy': at.top === null ? '100%' : '0%',
    } as CSSProperties);
  };

  useEffect(holdShield, []);
  const latest = useLatest({ place, close, findButton });
  useEffect(() => {
    if (!open) return;
    const onScroll = () => {
      const [was, now] = [anchor.current, latest.current.findButton()?.getBoundingClientRect()];
      if (was && now && Math.hypot(now.left - was.left, now.top - was.top) > ADRIFT) latest.current.close();
    };
    const onResize = () => latest.current.place();
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
    };
  }, [open, latest]);

  /** Tab has moved on. A click on the trigger closes by itself, and a popover inside this one keeps it open. */
  const onBlur = (e: FocusEvent) => {
    const to = e.relatedTarget;
    if (to && to !== findButton() && !to.closest('[popover]')) close();
  };

  return (
    <>
      {cloneElement(trigger, { popoverTarget: id, 'aria-haspopup': role, 'aria-expanded': open })}
      {createPortal(
        <div
          ref={ref}
          id={id}
          popover="auto"
          role={role}
          aria-label={label}
          tabIndex={-1}
          className={cx('lg lg--panel lg-pop k-pop', className)}
          style={style}
          onBeforeToggle={(e) => {
            if (e.newState !== 'open') return;
            place();
            setOpen(true);
          }}
          onToggle={(e) => {
            if (e.newState === 'open') onOpen(e.currentTarget);
            else setOpen(false);
          }}
          onKeyDown={onKeyDown}
          onBlur={onBlur}
        >
          <div className="k-pop-body">{filled && (typeof children === 'function' ? children(close) : children)}</div>
        </div>,
        document.body,
      )}
    </>
  );
}

export type MenuItem =
  | {
      readonly label: string;
      readonly detail?: string;
      readonly icon?: ReactNode;
      /** Shows a check mark and makes the item a radio choice. */
      readonly checked?: boolean;
      readonly danger?: boolean;
      readonly disabled?: boolean;
      readonly onSelect: () => void;
    }
  | 'divider';

export interface MenuProps extends Omit<PopoverProps, 'children'> {
  readonly items: readonly MenuItem[];
}

/** A pop-up menu. Arrow keys move, Enter chooses. */
export function Menu({ items, width = 250, ...rest }: MenuProps) {
  const choices = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>('.k-menu-item:not(:disabled)')];
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const list = choices(e.currentTarget);
    const at = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: (at + 1) % list.length, ArrowUp: (at - 1 + list.length) % list.length, Home: 0, End: list.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[to]?.focus();
  };
  return (
    <PopoverBase role="menu" width={width} onOpen={(panel) => choices(panel)[0]?.focus({ preventScroll: true })} onKeyDown={onKeyDown} {...rest}>
      {(close) => (
        <div className="k-menu">
          {items.map((item, i) =>
            item === 'divider' ? (
              <hr key={i} className="k-menu-divider" />
            ) : (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                tabIndex={-1} // arrow keys move inside a menu, Tab leaves it
                aria-checked={item.checked}
                className="k-menu-item"
                data-danger={item.danger || undefined}
                disabled={item.disabled}
                onClick={() => {
                  close();
                  item.onSelect();
                }}
              >
                {item.checked !== undefined && <span className="k-menu-check">{item.checked && <CheckIcon size={18} />}</span>}
                {item.icon}
                <span className="k-menu-text">
                  <span>{item.label}</span>
                  {item.detail && <span className="k-menu-detail">{item.detail}</span>}
                </span>
              </button>
            ),
          )}
        </div>
      )}
    </PopoverBase>
  );
}

export interface TermProps {
  /** Name of the term, as the heading of the definition. */
  readonly title: string;
  /** The definition: one or two plain sentences. */
  readonly text: string;
  /** The words in the running text. Default: the title. */
  readonly children?: ReactNode;
}

/** A word in running text that explains itself when tapped. */
export function Term({ title, text, children = title }: TermProps) {
  return (
    <Popover
      label={title}
      width={300}
      align="center"
      trigger={
        <button type="button" className="k-term">
          <span className="k-term-area">
            <span>{children}</span>
          </span>
        </button>
      }
    >
      <h3 className="k-term-title">{title}</h3>
      <p className="k-term-text">{text}</p>
    </Popover>
  );
}
