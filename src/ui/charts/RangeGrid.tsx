import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent, ReactNode } from 'react';
import { classCells, classCombos } from '@/poker/cards';
import { formatPercent } from '@/poker/format';
import { formatMix, mixPercents } from '@/poker/percents';
import { cx } from '@/ui/kit/cx';
import { useElementSize, useHasKeys, useLatest, useMediaQuery } from '@/ui/kit/hooks';
import { ACTION_COLORS, gridColor } from './palette';
import type { ChartAction } from './palette';
import { cellAt, cellGap, cellSize, cellStart, paintHand, paintRange, SIDE, zoomedSize } from './rangePaint';
import type { RangePaint } from './rangePaint';
import './charts.css';

interface RangeGridProps {
  /** Drawn from left to right in every cell, in the same order as `freq`. Most aggressive first. */
  readonly actions: readonly ChartAction[];
  /** [169] 0..1: how much of each hand is in the range. It sets how high a cell is filled. */
  readonly reach: readonly number[];
  /** [action][169] 0..1 */
  readonly freq: readonly (readonly number[])[];
  /** Name for screen readers: "Button opening range". */
  readonly label: string;
  readonly selected?: number | null;
  /** Reports the cell under the finger, pressed and dragged, tapped, or chosen with the arrow keys. Without it the grid only reads out. */
  readonly onSelect?: (cell: number) => void;
  /** The player's own hand, ringed. */
  readonly hero?: number | null;
  /** The read-out above the finger. Default: the hand and its mix. false leaves it to the screen. */
  readonly readout?: ((cell: number) => ReactNode) | false;
  readonly className?: string;
}

const HOLD_MS = 140;
const SLOP = 6;
/** How long a tap shows its read-out in a grid that selects nothing. */
const GLANCE_MS = 1800;

/**
 * All 169 starting hands. Suited hands lie above the diagonal, offsuit hands below, pairs on it.
 * One canvas: it repaints only when the data or the size changes, never while a finger moves over it.
 */
export function RangeGrid({ actions, reach, freq, label, selected = null, onSelect, hero = null, readout, className }: RangeGridProps) {
  const [box, { width }] = useElementSize<HTMLDivElement>();
  const canvas = useRef<HTMLCanvasElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const ratio = usePixelRatio();
  const hasKeys = useHasKeys();
  const [pointed, setPointed] = useState<number | null>(null); // under a finger, the mouse or the arrow keys
  const [keyed, setKeyed] = useState(false); // the arrow keys brought it there
  const paint = useMemo(() => ({ ratio, reach, freq, colors: actions.map(gridColor) }), [ratio, reach, freq, actions]);

  useLayoutEffect(() => {
    if (width) drawOn(canvas.current, Math.round(width * ratio), (g, side, font) => paintRange(g, side, { ...paint, font }));
  }, [width, ratio, paint]);

  const choose = useLatest((cell: number) => {
    if (cell !== selected) onSelect?.(cell);
  });
  useTouchScrub(surface, setPointed, choose, onSelect ? 0 : GLANCE_MS);

  const at = (e: PointerEvent<HTMLElement>) => {
    const area = e.currentTarget.getBoundingClientRect();
    return cellAt((e.clientX - area.left) / area.width, (e.clientY - area.top) / area.height);
  };
  const onMouse = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return; // see useTouchScrub
    const cell = at(e);
    setKeyed(false);
    setPointed(cell);
    if (e.buttons & 1) choose.current(cell);
  };
  const onClick = ({ target }: MouseEvent) => {
    const { hand } = (target as HTMLElement).dataset;
    if (hand) choose.current(Number(hand));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const from = pointed ?? selected;
    const move = STEPS[e.key];
    const leaves = e.key === 'Escape' && pointed !== null; // a sheet around the grid stays open
    if (!move && !leaves) return;
    e.preventDefault();
    if (!move) return setPointed(null);
    const clamp = (v: number) => Math.min(SIDE - 1, Math.max(0, v));
    // The first key shows where the reading starts.
    const cell = from === null ? (hero ?? 0) : clamp(Math.floor(from / SIDE) + move[0]) * SIDE + clamp((from % SIDE) + move[1]);
    setKeyed(true);
    setPointed(cell);
    choose.current(cell);
  };

  const gap = cellGap(ratio);
  const place = (cell: number): Place => {
    const side = Math.round(width * ratio);
    const [row, col] = [Math.floor(cell / SIDE), cell % SIDE];
    return {
      left: cellStart(col, side, gap) / ratio,
      top: cellStart(row, side, gap) / ratio,
      width: cellSize(col, side, gap) / ratio,
      height: cellSize(row, side, gap) / ratio,
    };
  };
  const magnified = pointed ?? selected;
  const spoken = selected ?? (keyed ? pointed : null);

  return (
    <div
      ref={surface}
      className={cx('ch-range', className)}
      role="group"
      aria-label={hasKeys ? `${label}. Use the arrow keys to read it.` : label}
      tabIndex={0}
      data-own-drag=""
      onPointerDown={onMouse}
      onPointerMove={onMouse}
      onPointerLeave={() => setPointed(null)}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onBlur={() => setPointed(null)}
    >
      <div ref={box} className="ch-range-box">
        <canvas ref={canvas} className="ch-range-all" aria-hidden="true" />
        <SpokenHands actions={actions} reach={reach} freq={freq} />
        {width > 0 && hero !== null && <span className="ch-range-hero" style={place(hero)} />}
        {width > 0 && magnified !== null && <Magnified hand={magnified} place={place(magnified)} paint={paint} follow={keyed} />}
        {width > 0 && pointed !== null && readout !== false && (
          <Loupe cell={place(pointed)} width={width}>
            {readout ? readout(pointed) : <RangeReadout cell={pointed} actions={actions} reach={reach} freq={freq} />}
          </Loupe>
        )}
      </div>
      <span className="sr-only" role="status">
        {spoken !== null && describeCell(spoken, actions, reach, freq)}
      </span>
    </div>
  );
}

interface RangeData {
  readonly actions: readonly ChartAction[];
  readonly reach: readonly number[];
  readonly freq: readonly (readonly number[])[];
}

const ROWS = Array.from({ length: SIDE }, (_, row) => classCells.slice(row * SIDE, (row + 1) * SIDE).map((_, col) => row * SIDE + col));

const SpokenHands = memo(function SpokenHands({ actions, reach, freq }: RangeData) {
  return (
    <div className="ch-range-hands" role="table" aria-label="Hands">
      {ROWS.map((row, i) => (
        <div key={i} role="row">
          {row.map((hand) => (
            <span key={hand} role="cell" data-hand={hand}>
              {describeCell(hand, actions, reach, freq)}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
});

/** Rows and columns that a key moves. Home and End run into the edge. */
const STEPS: Readonly<Record<string, readonly [number, number] | undefined>> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
  Home: [0, -SIDE],
  End: [0, SIDE],
};

interface Place {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

function drawOn(el: HTMLCanvasElement | null, side: number, draw: (g: CanvasRenderingContext2D, side: number, font: string) => void): void {
  const g = el?.getContext('2d');
  if (!el || !g) return;
  el.width = side;
  el.height = side;
  draw(g, side, getComputedStyle(el).fontFamily);
}

interface MagnifiedProps {
  readonly hand: number;
  readonly place: Place;
  readonly paint: Omit<RangePaint, 'font'>;
  /** Scrolls it into view when it moves. */
  readonly follow: boolean;
}

/** The cell in use, drawn larger on top of the grid. */
function Magnified({ hand, place, paint, follow }: MagnifiedProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = zoomedSize(Math.round(place.width * paint.ratio));
  useLayoutEffect(() => {
    drawOn(canvas.current, side, (g, px, font) => paintHand(g, px, hand, { ...paint, font }));
  }, [hand, side, paint]);
  useEffect(() => {
    if (follow) canvas.current?.scrollIntoView({ block: 'nearest' });
  }, [hand, follow]);
  const size = side / paint.ratio;
  return <canvas ref={canvas} className="ch-range-pick" aria-hidden="true" style={{ left: place.left + (place.width - size) / 2, top: place.top + (place.height - size) / 2, width: size, height: size }} />;
}

const LOUPE = 192;
const NARROW_LOUPE = 132;
/** From the cell, whose enlarged picture reaches a little further than itself. */
const ABOVE = 14;
const BESIDE = 10;

/**
 * Read-out above the finger, kept inside the width of the grid. Under a header or at the top of a sheet it would be
 * cut off there, so it moves beside the finger.
 */
function Loupe({ cell, width, children }: { cell: Place; width: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState<number | null>(null); // null: above the finger
  useLayoutEffect(() => {
    const el = box.current;
    if (!el?.parentElement) return;
    const roof = visibleTop(el) - el.parentElement.getBoundingClientRect().top;
    const middle = cell.top + cell.height / 2;
    setTop(cell.top - ABOVE - el.offsetHeight >= roof ? null : Math.max(roof + 6, middle - el.offsetHeight / 2));
  }, [cell.top, cell.height, children]);

  const right = cell.left + cell.width;
  if (top === null) {
    const middle = cell.left + cell.width / 2;
    const left = Math.min(width - LOUPE, Math.max(0, middle - LOUPE / 2));
    return (
      <div ref={box} className="ch-loupe" style={{ left, bottom: `calc(100% - ${cell.top - ABOVE}px)`, width: LOUPE, '--tip': `${Math.min(LOUPE - 18, Math.max(18, middle - left))}px` } as CSSProperties} aria-hidden="true">
        {children}
      </div>
    );
  }
  const onLeft = cell.left > width - right;
  const across = Math.min(LOUPE, Math.max(NARROW_LOUPE, Math.max(cell.left, width - right) - BESIDE));
  return (
    <div ref={box} className="ch-loupe" data-side={onLeft ? 'left' : 'right'} style={{ left: onLeft ? cell.left - BESIDE - across : right + BESIDE, top, width: across, '--tip': `${Math.max(18, cell.top + cell.height / 2 - top)}px` } as CSSProperties} aria-hidden="true">
      {children}
    </div>
  );
}

/** Upper edge of what can be seen of the box that cuts off an element. The scroll padding tells what a header covers. */
function visibleTop(el: Element): number {
  for (let node = el.parentElement; node; node = node.parentElement) {
    const { overflowY, scrollPaddingTop } = getComputedStyle(node);
    if (overflowY !== 'visible') return node.getBoundingClientRect().top + (parseFloat(scrollPaddingTop) || 0);
  }
  return 0;
}

interface RangeReadoutProps extends RangeData {
  readonly cell: number;
}

/** One hand and what it does. Used in the loupe, and useful beside or under a grid. */
function RangeReadout({ cell, actions, reach, freq }: RangeReadoutProps) {
  const inRange = reach[cell];
  return (
    <div className="ch-readout">
      <div className="ch-readout-head">
        <strong>{classCells[cell].name}</strong>
        <span>{inRange > 0.995 ? `${classCombos(cell)} combos` : inRange > 0 ? `${formatPercent(inRange)} in range` : 'Not in range'}</span>
      </div>
      {inRange > 0 &&
        mixOf(cell, actions, freq).map(({ action, percent }) => (
          <div key={action.label} className="ch-readout-row">
            <i style={{ background: gridColor(action) }} />
            <span>{action.label}</span>
            <b>{percent}</b>
          </div>
        ))}
    </div>
  );
}

function describeCell(cell: number, actions: RangeData['actions'], reach: RangeData['reach'], freq: RangeData['freq']): string {
  const { name } = classCells[cell];
  if (!(reach[cell] > 0)) return `${name}: not in range`;
  const often = reach[cell] > 0.995 ? '' : `, ${formatPercent(reach[cell])} in range`;
  return `${name}${often}: ${mixOf(cell, actions, freq).map(({ action, percent }) => `${action.label} ${percent}`).join(', ')}`;
}

/** What is done with a hand, without what rounds to nothing. */
function mixOf(cell: number, actions: readonly ChartAction[], freq: readonly (readonly number[])[]): readonly { readonly action: ChartAction; readonly percent: string }[] {
  const shares = freq.map((row) => row[cell]);
  const [texts, percents] = [formatMix(shares), mixPercents(shares)];
  return actions.map((action, i) => ({ action, percent: texts[i] })).filter((_, i) => percents[i] > 0);
}

/** Follows the window to a screen with another pixel density, and pinch zoom on desktop. */
function usePixelRatio(): number {
  const ratio = typeof devicePixelRatio === 'number' ? devicePixelRatio : 1;
  useMediaQuery(`(resolution: ${ratio}dppx)`); // re-renders when it stops matching
  return ratio;
}

/**
 * Reading with a finger inside a page that scrolls. A quick vertical swipe scrolls; holding still for a moment or
 * moving sideways starts reading, and from then on the page stays put. That needs a non-passive touchmove.
 */
function useTouchScrub(ref: { readonly current: HTMLElement | null }, point: (cell: number | null) => void, choose: { readonly current: (cell: number) => void }, glanceMs: number): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let start: { x: number; y: number } | null = null;
    let reading = false;
    let timer = 0;
    const read = (x: number, y: number) => {
      const area = el.getBoundingClientRect();
      const cell = cellAt((x - area.left) / area.width, (y - area.top) / area.height);
      point(cell);
      choose.current(cell);
    };
    const begin = (x: number, y: number) => {
      reading = true;
      read(x, y);
    };
    const onStart = (e: TouchEvent) => {
      clearTimeout(timer);
      point(null);
      reading = false;
      const { clientX: x, clientY: y } = e.touches[0];
      start = e.touches.length === 1 ? { x, y } : null;
      if (start) timer = window.setTimeout(() => begin(x, y), HOLD_MS);
    };
    const onMove = (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0];
      if (start && !reading) {
        const dx = Math.abs(x - start.x);
        const dy = Math.abs(y - start.y);
        if (Math.max(dx, dy) < SLOP) return;
        clearTimeout(timer);
        if (dy > dx) start = null; // the page scrolls
        else reading = true;
      }
      if (!reading) return;
      if (e.cancelable) e.preventDefault();
      read(x, y);
    };
    const onEnd = () => {
      clearTimeout(timer);
      const tapped = start && !reading;
      if (start && tapped) read(start.x, start.y);
      start = null;
      reading = false;
      if (tapped && glanceMs > 0) timer = window.setTimeout(() => point(null), glanceMs);
      else point(null);
    };
    const onCancel = () => {
      start = null;
      onEnd();
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onCancel);
    return () => {
      clearTimeout(timer);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onCancel);
    };
  }, [ref, point, choose, glanceMs]);
}

interface LegendProps {
  readonly actions: readonly ChartAction[];
  /** 0..1 for each action, printed after its name. Together they are the whole range. */
  readonly shares?: readonly number[];
  readonly className?: string;
}

/** Names the colours of a RangeGrid. */
export function RangeLegend({ actions, shares, className }: LegendProps) {
  const percents = shares && formatMix(shares);
  return (
    <ul className={cx('ch-legend', className)}>
      {actions.map((action, i) => (
        <li key={action.label}>
          <i data-outline={action.color === ACTION_COLORS.allin || undefined} style={{ background: gridColor(action) }} />
          {action.label}
          {percents && <b>{percents[i]}</b>}
        </li>
      ))}
    </ul>
  );
}
