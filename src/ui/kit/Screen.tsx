import { useLayoutEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';
import { cx } from './cx';

export interface ScreenHeaderProps {
  readonly title: string;
  /** Left side, usually the back button. */
  readonly leading?: ReactNode;
  /** Right side, one or two IconButtons. */
  readonly trailing?: ReactNode;
  /** Small title in the bar from the start, for screens one level down. Default: when `leading` is set. */
  readonly compact?: boolean;
}

/**
 * The top of a screen: a large title that scrolls away, and a bar with floating glass buttons that stays.
 * The small title appears in the bar once the large one is gone. Must be a direct child of the scroller.
 */
export function ScreenHeader({ title, leading, trailing, compact = leading !== undefined }: ScreenHeaderProps) {
  const bar = useRef<HTMLDivElement>(null);
  const large = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const scroller = bar.current?.parentElement;
    if (!scroller) return;
    const update = () => {
      const [b, h] = [bar.current, large.current];
      if (!b) return;
      b.toggleAttribute('data-scrolled', scroller.scrollTop > 4);
      if (!h) return;
      // On a phone the title shares the row with the buttons, on a wide screen it starts below the bar.
      const line = h.offsetTop < b.offsetHeight ? h.offsetTop + 14 : b.offsetHeight - 6;
      b.toggleAttribute('data-collapsed', h.offsetTop + h.offsetHeight - scroller.scrollTop < line);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    return () => scroller.removeEventListener('scroll', update);
  }, [compact]);

  const Small = compact ? 'h1' : 'span';
  return (
    <>
      <div ref={bar} className="k-bar" data-compact={compact || undefined}>
        <div className="k-bar-side">{leading}</div>
        <Small className="k-bar-title" aria-hidden={compact ? undefined : true}>
          {title}
        </Small>
        <div className="k-bar-side">{trailing}</div>
      </div>
      {!compact && (
        <h1 ref={large} className="k-large-title">
          {title}
        </h1>
      )}
    </>
  );
}

export interface ScreenProps extends Partial<ScreenHeaderProps> {
  readonly children: ReactNode;
  /** Something that stays in place under or over the content, such as a floating button. */
  readonly overlay?: ReactNode;
  readonly className?: string;
}

/**
 * One full screen with its own scroller. Children are laid out in one centred column with the page gutters and
 * 24px between them; the class "k-bleed" lets a child run from edge to edge.
 */
export function Screen({ title, leading, trailing, compact, children, overlay, className }: ScreenProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useScrollMemory(scroller, content);
  return (
    <div className={cx('k-screen', className)}>
      <div ref={scroller} className="k-scroller" data-scroller="" tabIndex={-1}>
        {title !== undefined && <ScreenHeader title={title} leading={leading} trailing={trailing} compact={compact} />}
        <div ref={content} className="k-content">
          {children}
        </div>
      </div>
      {overlay}
    </div>
  );
}

const positions = new Map<string, number>();

/** Main screens come back where they were left, as tabs do on iOS. Detail screens always start at the top. */
function useScrollMemory(scroller: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const [el, inner] = [scroller.current, content.current];
    const [key = ''] = location.hash.split('?');
    if (!el || !inner || key.includes('/')) return;
    const goal = positions.get(key) ?? 0;
    let restoring = goal > 0;
    // Lists often load after the first paint, so keep trying while the content grows.
    const ro = new ResizeObserver(() => {
      if (!restoring) return;
      el.scrollTop = goal;
      if (el.scrollTop >= goal - 1) restoring = false;
    });
    const giveUp = () => {
      restoring = false;
    };
    const save = () => {
      if (!restoring) positions.set(key, el.scrollTop);
    };
    if (restoring) {
      el.scrollTop = goal;
      ro.observe(inner);
    }
    const timer = setTimeout(giveUp, 1500);
    el.addEventListener('scroll', save, { passive: true });
    el.addEventListener('pointerdown', giveUp, { passive: true });
    el.addEventListener('wheel', giveUp, { passive: true });
    return () => {
      clearTimeout(timer);
      ro.disconnect();
      el.removeEventListener('scroll', save);
      el.removeEventListener('pointerdown', giveUp);
      el.removeEventListener('wheel', giveUp);
    };
  }, [scroller, content]);
}
