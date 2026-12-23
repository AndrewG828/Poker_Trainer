import { useRef } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { cx } from './cx';

export interface SegmentedOption<T extends string | number> {
  readonly value: T;
  readonly label: ReactNode;
  /** Needed when the label is not text. */
  readonly ariaLabel?: string;
  /** It stays in sight, so that people know it exists, but cannot be chosen now. */
  readonly disabled?: boolean;
}

export interface SegmentedProps<T extends string | number> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** Name of the group for screen readers. */
  readonly label: string;
  readonly size?: 'md' | 'sm';
  readonly className?: string;
}

/** px around the control in which a finger still counts as on it. */
const AWAY = 40;

/** One choice out of a few. Tap a segment, or take hold of the selected one and slide. */
export function Segmented<T extends string | number>({ options, value, onChange, label, size = 'md', className }: SegmentedProps<T>) {
  const root = useRef<HTMLDivElement>(null);
  const press = useRef<{ x: number; sliding: boolean } | null>(null);
  const index = options.findIndex((o) => o.value === value);
  /** The next option that can be chosen, around the ends. */
  const after = (start: number, step: number): number => {
    const { length } = options;
    const order = options.map((_, i) => (start + step * (i + 1) + length) % length);
    return order.find((i) => !options[i].disabled) ?? 0;
  };
  /** The one that Tab stops at. */
  const stop = index < 0 ? after(-1, 1) : index;

  const choose = (i: number, focus = false) => {
    const next = options[i];
    if (!next || next.disabled) return;
    if (next.value !== value) onChange(next.value);
    if (focus) root.current?.querySelectorAll<HTMLElement>('[role=radio]')[i]?.focus();
  };
  const segmentAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(options.length - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * options.length)));
  };
  /** Letting go far away from the control is how people change their mind. */
  const isNear = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return e.clientX > box.left - AWAY && e.clientX < box.right + AWAY && e.clientY > box.top - AWAY && e.clientY < box.bottom + AWAY;
  };
  /* The pointer is captured, so the segments never see the click: it is decided here, on release. */
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    press.current = { x: e.clientX, sliding: false };
    if (segmentAt(e) === index) e.currentTarget.dataset.held = '';
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const held = press.current;
    if (!held || !('held' in e.currentTarget.dataset)) return;
    held.sliding ||= Math.abs(e.clientX - held.x) > 8;
    if (held.sliding) choose(segmentAt(e));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (press.current?.sliding || (press.current && isNear(e))) choose(segmentAt(e));
    release(e);
  };
  const release = (e: PointerEvent<HTMLDivElement>) => {
    press.current = null;
    delete e.currentTarget.dataset.held;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 1, End: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    choose(after({ Home: -1, End: options.length }[e.key] ?? stop, step), true);
  };

  return (
    <div
      ref={root}
      role="radiogroup"
      aria-label={label}
      className={cx('k-seg', className)}
      data-size={size}
      data-own-drag=""
      style={{ '--n': options.length, '--i': Math.max(0, index) } as CSSProperties}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={release}
    >
      {index >= 0 && <span className="k-seg-thumb" aria-hidden="true" />}
      {options.map((option, i) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={i === index}
          aria-disabled={option.disabled}
          aria-label={option.ariaLabel}
          tabIndex={i === stop ? 0 : -1}
          className="k-seg-item"
          onClick={() => choose(i)} // from the keyboard and from screen readers
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
