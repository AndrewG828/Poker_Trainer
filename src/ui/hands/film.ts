/**
 * A finished hand as a film. Every frame is one thing that can be seen
 * happening at the table. Events that change nothing on screen, like the
 * player's own cards at showdown, belong to the frame before them, so that no
 * press on "forward" is ever without effect.
 */
import { HERO } from '@/poker/rules';
import type { HandConfig, HandEvent, TableView } from '@/poker/types';
import { viewAt } from '@/poker/view';

export interface Film {
  readonly config: HandConfig;
  readonly events: readonly HandEvent[];
  /** How many events have happened in each frame. The first one has the blinds posted and the cards dealt. */
  readonly frames: readonly number[];
}

const isInvisible = (e: HandEvent | undefined): boolean => e !== undefined && (e.t === 'end' || (e.t === 'reveal' && e.seat === HERO));

export function filmOf({ config, events }: Pick<Film, 'config' | 'events'>): Film {
  const start = events.findIndex((e) => e.t !== 'post');
  const frames: number[] = [];
  for (let count = start < 0 ? events.length : start; count <= events.length; count++) {
    while (isInvisible(events[count])) count++;
    frames.push(count);
  }
  return { config, events, frames };
}

export const lastFrame = ({ frames }: Film): number => frames.length - 1;

/** The table in a frame. Frames count as single steps, so the felt moves things from one to the next. */
export const viewOf = ({ config, events, frames }: Film, frame: number): TableView => ({ ...viewAt(config, events, frames[frame]), cursor: frame });

/** What happens between the frame before and this one. */
export const eventInto = ({ events, frames }: Film, frame: number): HandEvent | null => (frame > 0 ? events[frames[frame - 1]] : null);

/** The frame just before an event, for example with a decision still open. */
export const frameBefore = ({ frames }: Film, event: number): number => Math.max(0, frames.findLastIndex((count) => count <= event));

/** The decision a frame belongs to: the last one that has been reached, before that the first one. */
export const decisionAt = (decisionFrames: readonly number[], frame: number): number => Math.max(0, decisionFrames.findLastIndex((at) => at <= frame));
