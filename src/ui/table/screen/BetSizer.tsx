import { useEffect, useLayoutEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { tick } from '@/game/haptics';
import { sound } from '@/game/sound';
import { formatPercent, type AmountUnits } from '@/poker/format';
import { amountToSlider, potFraction, sliderToAmount } from '@/poker/sizing';
import type { Cents } from '@/poker/types';
import { actionColor } from '@/ui/charts/palette';
import { IconButton, MinusIcon, PlusIcon, Slider, useLatest } from '@/ui/kit';
import type { ActDock } from './dockModel';
import type { Guard } from './guard';
import { keepFocus } from './press';
import { isAllIn } from './sizes';
import { spoken } from './words';

interface BetSizerProps {
  readonly sizes: NonNullable<ActDock['sizes']>;
  readonly to: Cents;
  readonly units: AmountUnits;
  readonly guard: Guard;
  /** For whoever opened it with a key: the slider comes before the buttons that keep the focus otherwise. */
  readonly takesFocus: boolean;
  readonly onSize: (to: Cents) => void;
  readonly onStep: (direction: 1 | -1, big: boolean) => void;
}

/** Any size at all: a slider that clicks into place at the usual ones, and two buttons for half a big blind. */
export function BetSizer({ sizes: { facts, presets }, to, units, guard, takesFocus, onSize, onStep }: BetSizerProps) {
  const slider = useRef<HTMLDivElement>(null);
  const isWanted = useRef(takesFocus);
  useLayoutEffect(() => {
    if (isWanted.current) slider.current?.focus({ preventScroll: true });
  }, []);
  const share = potFraction(facts, to);
  return (
    <>
      <StepButton label="Less" isAtEnd={to <= facts.min} guard={guard} onStep={() => onStep(-1, false)}>
        <MinusIcon />
      </StepButton>
      <Slider
        ref={slider}
        label="Size"
        value={amountToSlider(facts, to)}
        valueText={`${spoken(units)(to)}, ${isAllIn(facts, to) ? 'all-in' : `${formatPercent(share)} of the pot`}`}
        onChange={(at) => onSize(sliderToAmount(facts, at))}
        ticks={presets.map((preset) => amountToSlider(facts, preset.to))}
        onSnap={() => {
          tick('detent');
          sound.play('detent');
        }}
        onStep={onStep}
        fill={actionColor({ kind: 'raise', allIn: isAllIn(facts, to), potShare: share })}
      />
      <StepButton label="More" isAtEnd={isAllIn(facts, to)} guard={guard} onStep={() => onStep(1, false)}>
        <PlusIcon />
      </StepButton>
    </>
  );
}

/** ms a finger rests on a step button before it repeats, and between two repeats. */
const HOLD_MS = 400;
const REPEAT_MS = 85;

interface StepButtonProps {
  readonly label: string;
  readonly isAtEnd: boolean;
  readonly guard: Guard;
  readonly onStep: () => void;
  readonly children: ReactNode;
}

/** One step per tap, and more of them while it is held. */
function StepButton({ label, isAtEnd, guard, onStep, children }: StepButtonProps) {
  const timer = useRef(0);
  const latest = useLatest({ onStep, isAtEnd });
  const stop = () => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const step = () => {
    if (latest.current.isAtEnd) return;
    latest.current.onStep();
    tick('detent');
  };
  const hold = (delay: number) => {
    stop();
    timer.current = window.setTimeout(() => {
      step();
      hold(REPEAT_MS);
    }, delay);
  };
  return (
    <IconButton
      surface="fill"
      label={label}
      className="dock-round"
      aria-disabled={isAtEnd || undefined}
      onMouseDown={keepFocus}
      onPointerDown={(e) => {
        if (e.button !== 0 || !guard.lets(e.timeStamp)) return;
        step();
        hold(HOLD_MS);
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onClick={(e) => e.detail === 0 && step()} // a key, or a screen reader: fingers have had their step already
    >
      {children}
    </IconButton>
  );
}
