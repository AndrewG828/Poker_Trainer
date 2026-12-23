import { useEffect, useRef } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { cx } from './cx';
import { useLatest } from './hooks';
import { MinusIcon, PlusIcon } from './icons';

export interface StepperProps {
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly min: number;
  readonly max: number;
  readonly step?: number;
  readonly label: string;
  /** How the value is shown between the buttons. */
  readonly format?: (value: number) => string;
  readonly className?: string;
}

/** Minus, value, plus. Holding a button repeats. */
export function Stepper({ value, onChange, min, max, step = 1, label, format = String, className }: StepperProps) {
  const change = useLatest((direction: 1 | -1) => {
    const next = Math.min(max, Math.max(min, value + direction * step));
    if (next !== value) onChange(next);
    return next !== value;
  });
  const onKeyDown = (e: KeyboardEvent) => {
    const direction = ({ ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 } as const)[e.key as 'ArrowRight'];
    if (!direction) return;
    e.preventDefault();
    change.current(direction);
  };
  return (
    <div role="group" aria-label={label} className={cx('k-stepper', className)} onKeyDown={onKeyDown}>
      <RepeatButton label="Less" disabled={value <= min} onStep={() => change.current(-1)}>
        <MinusIcon size={18} />
      </RepeatButton>
      <output className="k-stepper-value num" aria-live="polite">
        {format(value)}
      </output>
      <RepeatButton label="More" disabled={value >= max} onStep={() => change.current(1)}>
        <PlusIcon size={18} />
      </RepeatButton>
    </div>
  );
}

interface RepeatButtonProps {
  readonly label: string;
  /** Said with aria-disabled: a button that is really disabled would drop the keyboard focus it has. */
  readonly disabled: boolean;
  /** Returns false when there is nothing left to do. */
  readonly onStep: () => boolean;
  readonly children: ReactNode;
}

function RepeatButton({ label, disabled, onStep, children }: RepeatButtonProps) {
  const timer = useRef(0);
  const repeated = useRef(false);
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const start = () => {
    repeated.current = false;
    const again = () => {
      repeated.current = true;
      if (onStep()) timer.current = window.setTimeout(again, 90);
    };
    stop();
    timer.current = window.setTimeout(again, 420);
  };
  return (
    <button
      type="button"
      className="k-stepper-btn"
      aria-label={label}
      aria-disabled={disabled || undefined}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onClick={(e) => {
        const endsLongPress = repeated.current && e.detail > 0; // a click by key or screen reader has detail 0
        repeated.current = false;
        if (!endsLongPress) onStep();
      }}
    >
      {children}
    </button>
  );
}
