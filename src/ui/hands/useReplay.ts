import { useEffect, useMemo, useState } from 'react';
import { pace } from '@/game/pacing';
import type { Pace } from '@/game/pacing';
import { timeline } from '@/game/timeline';
import { HERO } from '@/poker/rules';
import { shallowEqual, useStore } from '@/store/createStore';
import { settings } from '@/store/settings';
import { lastFrame, viewOf } from './film';
import type { Film } from './film';

/** Time to read the table before somebody acts, in ms at normal speed. The player's own decisions are what this is about, so they get more. */
const BEFORE_OTHERS = 350;
const BEFORE_HERO = 1100;
/** From "play" on the last frame to the first action of the hand. */
const BEFORE_RESTART = 700;

interface Position {
  readonly frame: number;
  /** This frame was reached with a single step forward, so things move into it. */
  readonly moves: boolean;
  readonly playing: boolean;
}

export interface Replay extends Position {
  /** For the felt: times of the movement into this frame, or null when the table is simply there. */
  readonly pace: Pace | null;
  /** Shows a frame at once, and stops playing. */
  readonly jump: (frame: number) => void;
  readonly step: (direction: 1 | -1) => void;
  readonly toggle: () => void;
}

/** ms from the moment a frame is shown until the next one. */
function wait(film: Film, frame: number, moves: boolean, times: Pace): number {
  const now = viewOf(film, frame);
  if (!moves) return BEFORE_RESTART * times.factor;
  const { end, pause } = timeline(viewOf(film, frame - 1), now, times);
  if (frame === lastFrame(film)) return end;
  const reading = now.toAct < 0 ? 0 : now.toAct === HERO ? BEFORE_HERO : BEFORE_OTHERS;
  return end + pause + reading * times.factor;
}

/** Moves through a film by hand, or on its own at the speed of the table. */
export function useReplay(film: Film, start: number): Replay {
  const last = lastFrame(film);
  const [position, setPosition] = useState<Position>({ frame: Math.min(start, last), moves: false, playing: false });
  const { frame, moves, playing } = position;
  const speed = useStore(settings, ({ speed, motion }) => ({ speed, motion }), shallowEqual);
  const times = useMemo(() => pace(speed), [speed]);

  useEffect(() => {
    if (!playing) return;
    const next = () => setPosition((now) => (now.frame < last ? { frame: now.frame + 1, moves: true, playing: true } : { ...now, playing: false }));
    const timer = setTimeout(next, wait(film, frame, moves, times));
    return () => clearTimeout(timer);
  }, [playing, film, frame, moves, times, last]);

  return useMemo(() => {
    const at = (wanted: number): number => Math.min(last, Math.max(0, wanted));
    return {
      frame,
      moves,
      playing,
      pace: moves ? times : null,
      jump: (wanted) => setPosition((now) => (at(wanted) === now.frame && !now.playing ? now : { frame: at(wanted), moves: false, playing: false })),
      step: (direction) =>
        setPosition((now) => {
          const to = at(now.frame + direction);
          return { frame: to, moves: to > now.frame || (to === now.frame && now.moves), playing: false };
        }),
      toggle: () =>
        setPosition((now) => {
          if (now.playing) return { ...now, playing: false };
          // Something happens the moment the button is pressed, except on the last frame, which starts the hand again.
          return now.frame < last ? { frame: now.frame + 1, moves: true, playing: true } : { frame: 0, moves: false, playing: true };
        }),
    };
  }, [frame, moves, playing, times, last]);
}
