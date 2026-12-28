import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cx } from './cx';
import { useGlass, useLatest, useLinger, useMergedRef } from './hooks';
import { IconButton } from './IconButton';
import { CloseIcon } from './icons';
import { isTopOverlay, openOverlay } from './overlays';
import { dragSheet, settle } from './sheetDrag';

/** fit: as high as its content. medium: about half the screen. large: up to the status bar. */
export type Detent = 'fit' | 'medium' | 'large';

interface SheetProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly title?: ReactNode;
  /** Name for screen readers when there is no title. */
  readonly label?: string;
  /** Heights the sheet can rest at, small to large. It opens at the first one. Default ['large']. */
  readonly detents?: readonly Detent[];
  /** Dims and disables everything behind it. Turn it off when the player should keep reading the table. */
  readonly modal?: boolean;
  /** From 760px the sheet becomes a panel: a dialog in the centre or a column at the right edge. */
  readonly wide?: 'center' | 'side';
  /** Beside the close button. */
  readonly trailing?: ReactNode;
  /** Stays at the bottom while the content scrolls. */
  readonly footer?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}

const EXIT_MS = 340;

/** A bottom sheet of glass. Everything inside is a plain fill: no Glass and no glass IconButton in here. */
export function Sheet({ open, ...rest }: SheetProps) {
  const panel = useRef<HTMLDivElement>(null);
  const mounted = useLinger(open, EXIT_MS, panel);
  // On its way out a sheet shows what it showed last: callers often clear the content together with `open`.
  const kept = useRef(rest);
  useLayoutEffect(() => {
    if (open) kept.current = rest;
  });
  return mounted ? createPortal(<Panel open={open} panel={panel} {...(open ? rest : kept.current)} />, document.body) : null;
}

interface PanelProps extends SheetProps {
  readonly panel: RefObject<HTMLDivElement | null>;
}

function Panel({ open, panel, onClose, title, label, detents = ['large'], modal = true, wide = 'center', trailing, footer, className, children }: PanelProps) {
  const head = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  /** Where the keyboard was. After a mouse or a finger nobody sees a focus, and Space would open the sheet once more. */
  const opener = useRef<Element | null>(null);
  const glass = useGlass<HTMLDivElement>({ lens: false }); // under this much blur nobody would see it, and it costs a pass over the whole screen
  const ref = useMergedRef(glass, panel);
  const titleId = useId();
  const [step, setStep] = useState(0);
  const detent = detents[Math.min(step, detents.length - 1)] ?? 'large';
  const latest = useLatest({ onClose, step, count: detents.length });

  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    opener.current = document.activeElement?.matches(':focus-visible') ? document.activeElement : null;
    const close = openOverlay(el, modal);
    if (modal) el.focus({ preventScroll: true });
    return close;
  }, [open, modal, panel]);
  // Apart from the above, because React puts the focus back to where it was after the cleanup of a layout effect.
  useEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    return () => {
      if (!modal && !el.contains(document.activeElement)) return;
      if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
      const held = document.activeElement;
      if (held instanceof HTMLElement && (el.contains(held) || !held.matches(':focus-visible'))) held.blur();
    };
  }, [open, modal, panel]);

  useEffect(() => {
    if (!open) return;
    setStep(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || !panel.current || !isTopOverlay(panel.current)) return;
      e.preventDefault();
      latest.current.onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, latest, panel]);

  useEffect(() => {
    const [el, top, scroller] = [panel.current, head.current, body.current];
    if (!el || !top || !scroller) return;
    return dragSheet(el, {
      head: top,
      body: scroller,
      canGrow: () => latest.current.step < latest.current.count - 1,
      onRelease: (release) => {
        const { step: at, count } = latest.current;
        const next = settle(release, el.offsetHeight, at < count - 1, at > 0);
        if (next === 'close') latest.current.onClose();
        else if (next === 'grow') setStep(at + 1);
        else if (next === 'shrink') setStep(at - 1);
      },
    });
  }, [latest, panel]);

  return (
    <>
      {modal && <div className="k-scrim" data-closed={!open || undefined} onClick={onClose} aria-hidden="true" />}
      <div
        ref={ref}
        className={cx('lg lg--panel k-sheet', className)}
        role="dialog"
        aria-modal={modal || undefined}
        aria-labelledby={title !== undefined ? titleId : undefined}
        aria-label={title === undefined ? label : undefined}
        tabIndex={-1}
        data-detent={detent}
        data-wide={wide}
        data-closed={!open || undefined}
      >
        <div ref={head} className="k-sheet-head">
          <span className="k-sheet-grab" aria-hidden="true" />
          <div className="k-sheet-title">
            {title !== undefined && <h2 id={titleId}>{title}</h2>}
            <div className="k-sheet-actions">
              {trailing}
              <IconButton surface="fill" size="sm" label="Close" onClick={onClose}>
                <CloseIcon />
              </IconButton>
            </div>
          </div>
        </div>
        <div ref={body} className="k-sheet-body">
          {children}
        </div>
        {footer !== undefined && <div className="k-sheet-foot">{footer}</div>}
      </div>
    </>
  );
}
