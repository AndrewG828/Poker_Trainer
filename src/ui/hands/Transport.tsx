import { useMemo } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import type { Grade } from '@/coach/types';
import { EyeIcon, EyeOffIcon, GradeGlyph, IconButton, PauseIcon, PlayIcon, Slider, useElementSize } from '@/ui/kit';
import { axisOf } from './axis';
import type { Replay } from './useReplay';

/** A decision on the time line. */
export interface Mark {
  readonly frame: number;
  readonly grade: Grade;
}

interface TransportProps extends ScrubberProps {
  readonly open: boolean;
  readonly onOpen: (open: boolean) => void;
  /** What is to be seen at the table, as text. */
  readonly children: ReactNode;
}

/** Everything that moves the table. Buttons at their end keep the focus, so they are not really disabled. */
export function Transport({ replay, last, open, onOpen, children, ...line }: TransportProps) {
  const { frame, playing } = replay;
  return (
    <div className="hr-controls" role="group" aria-label="Replay">
      <IconButton label="Start of the hand" surface="plain" className="hr-start" aria-disabled={frame === 0} onClick={() => replay.jump(0)}>
        <StartIcon />
      </IconButton>
      <IconButton label="One step back" surface="plain" className="hr-back" aria-disabled={frame === 0} onClick={() => replay.step(-1)}>
        <StepBackIcon />
      </IconButton>
      <IconButton label={playing ? 'Pause' : 'Play the hand'} surface="plain" className="hr-play" onClick={replay.toggle}>
        {playing ? <PauseIcon /> : <PlayIcon />}
      </IconButton>
      <IconButton label="One step forward" surface="plain" className="hr-next" aria-disabled={frame === last} onClick={() => replay.step(1)}>
        <StepIcon />
      </IconButton>
      <IconButton label="Everybody's cards face up" surface="plain" className="hr-eye" aria-pressed={open} onClick={() => onOpen(!open)}>
        {open ? <EyeIcon /> : <EyeOffIcon />}
      </IconButton>
      <Scrubber replay={replay} last={last} {...line} />
      <p className="hr-caption" role="status">
        {children}
      </p>
    </div>
  );
}

interface ScrubberProps {
  readonly replay: Replay;
  /** Number of the last frame. */
  readonly last: number;
  readonly marks: readonly Mark[];
  /** What happens in this frame. */
  readonly text: string;
  /** To the next or previous decision. */
  readonly onDecision: (direction: 1 | -1) => void;
}

/** Width of the thumb of a slider. Its middle never gets closer to an end than half of that. */
const THUMB = 38;

/** The time line of the hand. The decisions stand above it, where the thumb never covers them. */
function Scrubber({ replay, last, marks, text, onDecision }: ScrubberProps) {
  const [box, { width }] = useElementSize<HTMLDivElement>();
  const { place, frameAt } = useMemo(() => axisOf(marks.map(({ frame }) => frame), last, Math.max(0, width - THUMB)), [marks, last, width]);
  return (
    <div ref={box} className="hr-line">
      <Slider
        value={place(replay.frame)}
        onChange={(value) => replay.jump(frameAt(value))}
        onStep={(direction, big) => (big ? onDecision(direction) : replay.step(direction))}
        ticks={marks.map(({ frame }) => place(frame))}
        snap={9}
        label="Moment of the hand"
        valueText={text}
        fill="rgb(255 255 255 / .55)"
      />
      {marks.map(({ frame, grade }) => (
        <span key={frame} className="hr-mark" style={{ '--t': place(frame) } as CSSProperties}>
          <GradeGlyph grade={grade} size={16} />
        </span>
      ))}
    </div>
  );
}

/* Solid like the play icon, and the way video editors draw them: a bar in front of the arrow means "to the edge". */
const StepIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="4" y="5" width="2.7" height="14" rx="1.35" />
    <path d="M9.6 6.9c0-1.4 1.5-2.2 2.7-1.5l7.4 5c1.1.8 1.1 2.4 0 3.2l-7.4 5c-1.2.7-2.7-.1-2.7-1.5Z" />
  </svg>
);

const StepBackIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="17.3" y="5" width="2.7" height="14" rx="1.35" />
    <path d="M14.4 6.9c0-1.4-1.5-2.2-2.7-1.5l-7.4 5c-1.1.8-1.1 2.4 0 3.2l7.4 5c1.2.7 2.7-.1 2.7-1.5Z" />
  </svg>
);

const StartIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <rect x="2.8" y="5" width="2.7" height="14" rx="1.35" />
    <path d="M13.4 7.6c0-1.3-1.4-2-2.4-1.3l-5 4.3c-.9.7-.9 2.1 0 2.8l5 4.3c1 .7 2.4 0 2.4-1.3Z" />
    <path d="M21.6 7.6c0-1.3-1.4-2-2.4-1.3l-5 4.3c-.9.7-.9 2.1 0 2.8l5 4.3c1 .7 2.4 0 2.4-1.3Z" />
  </svg>
);
