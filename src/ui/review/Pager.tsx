import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { prefersStill } from '@/ui/kit';

interface PagerProps {
  readonly pages: readonly { readonly key: string | number; readonly content: ReactNode }[];
  readonly at: number;
  readonly onAt: (page: number) => void;
}

/** A movement that makes no progress for this long will not arrive any more. Safari before 26.2 has no `scrollend`. */
const STUCK_MS = 300;

/**
 * Pages side by side, moved with the finger. The browser scrolls and snaps, so it feels like every other pager on
 * the device. The box is as high as the page in view.
 */
export function Pager({ pages, at, onAt }: PagerProps) {
  const track = useRef<HTMLDivElement>(null);
  /** The page the scroller is on or on its way to. Null before it is placed. */
  const known = useRef<number | null>(null);
  /** The width of a page when it was placed. */
  const width = useRef(0);
  /** On its way after a tap: the pages it passes are not opened. Until it arrives, or a finger takes over. */
  const isSent = useRef(false);
  const stuck = useRef(0);
  const [height, setHeight] = useState<number | undefined>(undefined);

  /** Turning the device changes the width of the pages, and then Safari may snap to another one. */
  const isTurned = (el: HTMLElement): boolean => el.clientWidth !== width.current;

  const place = (el: HTMLElement, behavior: ScrollBehavior) => {
    width.current = el.clientWidth;
    el.scrollTo({ left: (known.current ?? 0) * el.clientWidth, behavior });
  };
  const isThere = (el: HTMLElement): boolean => Math.abs(el.scrollLeft - (known.current ?? 0) * el.clientWidth) < 2;

  /** Lets a movement arrive. The last tap decides, so one that got stuck is brought to its end. */
  const watch = (el: HTMLElement) => {
    clearTimeout(stuck.current);
    isSent.current = !isThere(el);
    if (isSent.current) stuck.current = window.setTimeout(() => place(el, 'instant'), STUCK_MS);
  };
  const letGo = () => {
    clearTimeout(stuck.current);
    isSent.current = false;
  };

  useLayoutEffect(() => {
    const el = track.current;
    if (!el || known.current === at) return; // the finger brought it here
    const jumps = known.current === null || prefersStill();
    known.current = at;
    place(el, jumps ? 'instant' : 'smooth');
    watch(el);
  }, [at]);

  useLayoutEffect(() => {
    const el = track.current;
    const page = el?.children[at];
    if (!el || !(page instanceof HTMLElement)) return;
    const measure = () => {
      if (isTurned(el)) place(el, 'instant');
      setHeight(page.offsetHeight);
    };
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(page);
    return () => watcher.disconnect();
  }, [at]);

  useEffect(() => () => clearTimeout(stuck.current), []);

  const onScroll = () => {
    const el = track.current;
    if (!el || el.clientWidth === 0) return;
    if (isTurned(el)) return place(el, 'instant');
    if (isSent.current) return watch(el);
    const nearest = Math.min(pages.length - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth)));
    if (nearest === known.current) return;
    known.current = nearest;
    onAt(nearest);
  };

  return (
    <div ref={track} className="rv-pager" style={{ height }} tabIndex={-1} onScroll={onScroll} onPointerDown={letGo} onWheel={letGo}>
      {pages.map(({ key, content }, i) => (
        <div key={key} className="rv-page" aria-hidden={i !== at || undefined} inert={i !== at}>
          {content}
        </div>
      ))}
    </div>
  );
}
