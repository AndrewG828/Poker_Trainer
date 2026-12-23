import { useEffect, useRef } from 'react';
import type { CSSProperties, MouseEvent, ReactNode } from 'react';
import { Glass } from './Glass';
import { WIDE } from './hooks';
import { prefersStill } from './motion';
import { parseRoute } from './router';

export interface TabItem {
  readonly key: string;
  /** One word. */
  readonly label: string;
  readonly href: string;
  readonly icon: ReactNode;
  /** Filled twin of the icon, shown while the tab is selected. */
  readonly activeIcon: ReactNode;
}

export interface TabBarProps {
  readonly items: readonly TabItem[];
  /** Key of the selected tab. */
  readonly current: string | null;
  /** Slides out of the screen, for the table. */
  readonly hidden?: boolean;
}

/**
 * The floating tab bar. On a phone it sits at the bottom and shrinks to the current tab while the player
 * scrolls down; from 760px it floats at the top centre. A tap on the current tab goes back to the top of its screen.
 * Never fade it: glass moves, it does not dissolve.
 */
export function TabBar({ items, current, hidden = false }: TabBarProps) {
  const bar = useRef<HTMLElement>(null);
  const thumb = useRef<HTMLSpanElement>(null);
  const index = items.findIndex((item) => item.key === current);
  const before = useRef(index);

  useEffect(() => (bar.current ? minimizeOnScroll(bar.current) : undefined), []);
  useEffect(() => {
    bar.current?.removeAttribute('data-min');
    const moved = before.current >= 0 && index >= 0 && before.current !== index;
    before.current = index;
    // The selection stretches while it travels, like a drop.
    if (moved && !prefersStill()) thumb.current?.animate([{ scale: '1 1' }, { scale: '1.12 .9', offset: 0.3 }, { scale: '1 1' }], { duration: 420, easing: 'ease-out' });
  }, [index]);

  const expand = () => bar.current?.removeAttribute('data-min');
  const onClick = (e: MouseEvent) => {
    if (bar.current?.hasAttribute('data-min') && !matchMedia(WIDE).matches) {
      e.preventDefault(); // a tap on the small bar only opens it again
      expand();
      return;
    }
    // From a page inside the tab, such as one hand, the link leads out again. On its first page there is nowhere to go:
    // following it would only add a step to the history and drop what the address says about filters.
    const isHere = (e.target as Element).closest('a')?.getAttribute('aria-current') === 'page' && parseRoute(location.hash).id === null;
    if (!isHere || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    document.querySelector('[data-scroller]')?.scrollTo({ top: 0, behavior: prefersStill() ? 'auto' : 'smooth' });
  };

  return (
    <Glass
      as="nav"
      ref={bar}
      size="bar"
      capsule
      interactive="light"
      className="k-tabbar"
      aria-label="Main"
      data-hidden={hidden || undefined}
      inert={hidden}
      style={{ '--n': items.length, '--i': Math.max(0, index) } as CSSProperties}
      onClickCapture={onClick}
      onFocusCapture={(e) => {
        if (e.target.matches(':focus-visible')) expand();
      }}
    >
      {index >= 0 && <span ref={thumb} className="k-tabbar-thumb" aria-hidden="true" />}
      {items.map((item) => (
        <a key={item.key} href={item.href} className="k-tab" aria-current={item.key === current ? 'page' : undefined}>
          {item.key === current ? item.activeIcon : item.icon}
          <span>{item.label}</span>
        </a>
      ))}
    </Glass>
  );
}

/**
 * Shrinks the bar after `travel` px of scrolling down and brings it back on the way up and with every new screen.
 * Scroll events do not bubble, so this listens in the capture phase: every element marked data-scroller counts.
 */
function minimizeOnScroll(bar: HTMLElement, travel = 24): () => void {
  let scroller: HTMLElement | null = null;
  let last = 0;
  let run = 0; // distance since the last turn
  const expand = () => bar.removeAttribute('data-min');
  const onScroll = (e: Event) => {
    const el = e.target;
    if (!(el instanceof HTMLElement) || !('scroller' in el.dataset)) return;
    const y = Math.min(Math.max(0, el.scrollTop), el.scrollHeight - el.clientHeight); // ignore rubber-banding
    if (el !== scroller) {
      scroller = el;
      last = y;
      run = 0;
    }
    const d = y - last;
    last = y;
    run = d * run >= 0 ? run + d : d;
    if (y < travel || run < -travel) expand();
    else if (run > travel) bar.setAttribute('data-min', '');
  };
  document.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('hashchange', expand);
  return () => {
    document.removeEventListener('scroll', onScroll, { capture: true });
    window.removeEventListener('hashchange', expand);
  };
}
