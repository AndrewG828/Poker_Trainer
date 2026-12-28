import { useRef } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, Ref } from 'react';
import { cx } from './cx';
import { clamp01, nextTick, pointToValue, snapToTicks } from './sliderMath';

/** Width of the resting thumb in px. The CSS draws it larger while it is held. */
const THUMB = 38;
/** A finger that moved this far sideways wants to slide, not to scroll the page. */
const SIDEWAYS = 4;

interface Held {
  readonly id: number;
  readonly x: number;
  /** From the middle of the thumb to the finger. */
  readonly offset: number;
  readonly start: number;
  value: number;
  tick: number;
  /** Down beside the thumb, and it is still open whether this becomes a tap, a slide or a scroll. */
  undecided: boolean;
}

interface SliderProps {
  /** 0..1 */
  readonly value: number;
  readonly onChange: (value: number) => void;
  /** Finger lifted, or a key pressed. */
  readonly onCommit?: (value: number) => void;
  readonly label: string;
  /** What the value means, read out and nothing else: "18.4 big blinds". Default is the percentage. */
  readonly valueText?: string;
  /** Marks on the track, 0..1. The thumb snaps to them. */
  readonly ticks?: readonly number[];
  /** How close to a tick the thumb jumps onto it, in px. 0 turns snapping off. Default 6. */
  readonly snap?: number;
  /** Called when the thumb lands on another tick while dragging, for a haptic or a click sound. */
  readonly onSnap?: (tick: number) => void;
  /** Size of one arrow-key step, 0..1. With Shift it is five times as much. Default .02. */
  readonly step?: number;
  /** Replaces the arrow-key arithmetic, for values that are not linear. `big` is Shift. */
  readonly onStep?: (direction: 1 | -1, big: boolean) => void;
  /** Any CSS background for the filled part. */
  readonly fill?: string;
  readonly disabled?: boolean;
  readonly className?: string;
  readonly ref?: Ref<HTMLDivElement>;
}

/**
 * A horizontal slider with a 44px hit area. Grabbing the thumb off-centre does not move it, and scrolling the page
 * with a finger that happens to start on the track changes nothing.
 */
export function Slider({
  value,
  onChange,
  onCommit,
  label,
  valueText,
  ticks = [],
  snap = 6,
  onSnap,
  step = 0.02,
  onStep,
  fill,
  disabled = false,
  className,
  ref,
}: SliderProps) {
  const drag = useRef<Held | null>(null);

  const moveTo = (e: PointerEvent<HTMLDivElement>, held: Held) => {
    const box = e.currentTarget.getBoundingClientRect();
    const raw = pointToValue(e.clientX - box.left - held.offset, box.width, THUMB);
    const landed = snapToTicks(raw, ticks, box.width - THUMB, snap);
    if (landed.tick !== held.tick) {
      held.tick = landed.tick;
      if (landed.tick >= 0) onSnap?.(landed.tick);
    }
    if (landed.value === held.value) return;
    held.value = landed.value;
    onChange(landed.value);
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || e.button !== 0 || drag.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const centre = THUMB / 2 + clamp01(value) * (box.width - THUMB);
    const offset = e.clientX - box.left - centre;
    const grabbed = Math.abs(offset) <= THUMB / 2 + 6;
    const held: Held = { id: e.pointerId, x: e.clientX, offset: grabbed ? offset : 0, start: value, value, tick: ticks.indexOf(value), undecided: !grabbed && e.pointerType === 'touch' };
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = held;
    if (held.undecided) return;
    e.currentTarget.dataset.held = '';
    moveTo(e, held);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (disabled || held?.id !== e.pointerId) return;
    if (held.undecided && Math.abs(e.clientX - held.x) < SIDEWAYS) return;
    held.undecided = false;
    e.currentTarget.dataset.held = '';
    moveTo(e, held);
  };
  const release = (e: PointerEvent<HTMLDivElement>): Held | null => {
    const held = drag.current;
    if (held?.id !== e.pointerId) return null;
    drag.current = null;
    delete e.currentTarget.dataset.held;
    return held;
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const held = release(e);
    if (!held) return;
    if (held.undecided) moveTo(e, held); // a tap on the track
    onCommit?.(held.value);
  };
  /** The browser took the finger to scroll the page. */
  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    const held = release(e);
    if (held && held.value !== held.start) onChange(held.start);
  };
  const set = (next: number) => {
    onChange(next);
    onCommit?.(next);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (disabled) return;
    const direction = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as const)[e.key as 'ArrowRight'];
    if (direction) {
      if (onStep) onStep(direction, e.shiftKey);
      else set(clamp01(value + direction * step * (e.shiftKey ? 5 : 1)));
    } else if (e.key === 'PageUp') set(nextTick(value, ticks, 1));
    else if (e.key === 'PageDown') set(nextTick(value, ticks, -1));
    else if (e.key === 'Home') set(0);
    else if (e.key === 'End') set(1);
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={ref}
      className={cx('k-slider', className)}
      style={{ '--v': clamp01(value), ...(fill && { '--slider-fill': fill }) } as CSSProperties}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamp01(value) * 100)}
      aria-valuetext={valueText ?? `${Math.round(clamp01(value) * 100)}%`}
      aria-disabled={disabled || undefined}
      data-own-drag=""
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
    >
      <span className="k-slider-track">
        <span className="k-slider-fill" />
      </span>
      {ticks.map((t) => (
        <span key={t} className="k-slider-tick" data-under={t < value || undefined} style={{ '--t': t } as CSSProperties} />
      ))}
      <span className="k-slider-thumb" />
    </div>
  );
}
