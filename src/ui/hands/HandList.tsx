import { memo, useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { HandSummary } from '@/coach/types';
import { columnStyle } from '@/poker/format';
import type { AmountUnits } from '@/poker/format';
import type { Block, Day } from './days';
import { HandRow } from './HandRow';
import { dayName } from './when';

interface HandListProps {
  /** The latest day first. */
  readonly days: readonly Day[];
  readonly units: AmountUnits['units'];
  readonly hrefOf: (hand: HandSummary) => string;
  /** At the end of the line above each day. */
  readonly totalOf: (hands: readonly HandSummary[]) => ReactNode;
}

/**
 * All hands by day. Every block has its full height from the start, so the page is as long as the history and can be
 * scrolled anywhere, but only blocks near the screen have rows in them: 20,000 hands cost as much as 100.
 */
export function HandList({ days, units, hrefOf, totalOf }: HandListProps) {
  const [watch] = useState(createWatcher);
  const now = Date.now();
  return (
    <div className="hh-days">
      {days.map((day, i) => (
        <section key={day.start} className="hh-day">
          <header className="hh-day-head">
            <h2>{dayName(day.start, now)}</h2>
            <span className="num">{totalOf(day.hands)}</span>
          </header>
          <div className="hh-card k-surface">
            {day.blocks.map((block, j) => (
              <BlockRows key={block.key} block={block} isFirst={i + j < 2} watch={watch} units={units} fixed={hasCents(day.hands, units)} hrefOf={hrefOf} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

const hasCents = (hands: readonly HandSummary[], units: AmountUnits['units']): boolean =>
  columnStyle(hands.map(({ net }) => net), units).fixed;

interface BlockRowsProps extends Pick<HandListProps, 'units' | 'hrefOf'> {
  readonly block: Block;
  /** Drawn at once, before anybody has looked where it is. */
  readonly isFirst: boolean;
  readonly fixed: boolean;
  readonly watch: Watch;
}

const BlockRows = memo(function BlockRows({ block, isFirst, watch, units, fixed, hrefOf }: BlockRowsProps) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(isFirst);
  useEffect(() => (box.current ? watch(box.current, setNear) : undefined), [watch]);
  const counts = { '--rows': block.hands.length - block.quiet, '--quiet-rows': block.quiet } as CSSProperties;
  return (
    <div ref={box} className="hh-block" style={counts}>
      {near && block.hands.map((hand) => <HandRow key={hand.id} hand={hand} href={hrefOf(hand)} units={units} fixed={fixed} />)}
    </div>
  );
});

type Watch = (el: Element, onChange: (near: boolean) => void) => () => void;

/** Tells elements when they come near the visible part of their scroller, and when they are far away again. */
function createWatcher(): Watch {
  const listeners = new Map<Element, (near: boolean) => void>();
  let observer: IntersectionObserver | null = null;
  return (el, onChange) => {
    observer ??= new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => listeners.get(target)?.(isIntersecting)), {
      root: el.closest('[data-scroller]'),
      rootMargin: '1200px 0px', // a hard flick covers this in about a quarter of a second
    });
    listeners.set(el, onChange);
    observer.observe(el);
    return () => {
      listeners.delete(el);
      observer?.unobserve(el);
      if (listeners.size > 0) return;
      observer?.disconnect();
      observer = null;
    };
  };
}
