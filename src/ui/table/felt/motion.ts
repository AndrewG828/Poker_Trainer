/**
 * Every movement at the table as data for `Element.animate`. The parts are drawn
 * where they belong; a movement starts somewhere else and ends in that place, so
 * nothing is left over once it has played. Only transform and opacity change.
 */
import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { EASE, FOLD_TRAVEL } from '@/game/pacing';
import type { Stage } from '@/game/timeline';
import type { Box, TableLayout } from './layout';
import { CARD_RATIO, type CardPlace, type PilePlace } from './parts';

export interface Motion {
  readonly frames: Keyframe[];
  readonly timing: KeyframeAnimationOptions;
}

/** A place seen from another one. */
interface Offset {
  readonly x: number;
  readonly y: number;
  /** Degrees. */
  readonly turn?: number;
  readonly scale?: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Plays `motion` on the element whenever it changes. Without one, and as soon as it is over, the element just rests in its place. */
export function useMotion<T extends HTMLElement>(motion: Motion | null): RefObject<T | null> {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    if (!motion || !ref.current) return;
    const animation = ref.current.animate(motion.frames, motion.timing);
    return () => animation.cancel();
  }, [motion]);
  return ref;
}

export const middleOf = ({ x, y, w, h }: Box): Point => ({ x: x + w / 2, y: y + h / 2 });

/** Middle of a card that lies at `place` in a seat or on the board, whose corner is `origin`. */
export const middleOfCard = (origin: Point, { x, y, width }: CardPlace): Point => ({ x: origin.x + x + width / 2, y: origin.y + y + (width * CARD_RATIO) / 2 });

const between = (from: Point, to: Point, share = 1): Point => ({ x: (to.x - from.x) * share, y: (to.y - from.y) * share });

const HERE = 'none';
const away = ({ x, y, turn = 0, scale = 1 }: Offset): string => `translate(${x}px, ${y}px) rotate(${turn}deg) scale(${scale})`;

const timing = ({ at, ms }: Stage, easing: string, fill: FillMode): KeyframeAnimationOptions => ({ delay: at, duration: ms, easing, fill });

/** Comes in from `offset`, and is fully visible after this share of the way. */
const arrive = (offset: Offset, stage: Stage, easing: string, visibleFrom: number): Motion => ({
  frames: [{ transform: away(offset), opacity: 0 }, { opacity: 1, offset: visibleFrom }, { transform: HERE, opacity: 1 }],
  timing: timing(stage, easing, 'backwards'),
});

/** Goes to `offset` and stays invisible there. It starts to fade after this share of the way. */
const leave = (offset: Offset, stage: Stage, easing: string, visibleUntil: number): Motion => ({
  frames: [{ transform: HERE, opacity: 1 }, { opacity: 1, offset: visibleUntil }, { transform: away(offset), opacity: 0 }],
  timing: timing(stage, easing, 'both'),
});

export const fadeIn = (stage: Stage): Motion => ({ frames: [{ opacity: 0 }, { opacity: 1 }], timing: timing(stage, 'linear', 'backwards') });
export const fadeOut = (stage: Stage): Motion => ({ frames: [{ opacity: 1 }, { opacity: 0 }], timing: timing(stage, 'linear', 'both') });

/** With reduced motion things cross-fade where they are. */
interface Manner {
  readonly still: boolean;
}

/** Is there from the end of the stage on, all at once. */
export const appearAfter = (stage: Stage, { still }: Manner): Motion =>
  still ? fadeIn(stage) : { frames: [{ opacity: 0 }, { opacity: 0 }], timing: { duration: stage.at + stage.ms, fill: 'backwards' } };
/** Is gone from the end of the stage on, all at once. */
export const vanishAfter = (stage: Stage, { still }: Manner): Motion =>
  still ? fadeOut(stage) : { frames: [{ opacity: 1 }, { opacity: 1, offset: 1 }, { opacity: 0, offset: 1 }], timing: { duration: stage.at + stage.ms, fill: 'both' } };

/** The deck is out of sight behind the middle of the upper edge. */
const deckOf = ({ area }: TableLayout): Point => ({ x: area.w / 2, y: 0 });

/** From the deck to a player. The second card comes in at a slightly different angle, as from a hand. */
export function dealt(table: TableLayout, card: Point, width: number, order: 0 | 1, stage: Stage, { still }: Manner): Motion {
  if (still) return fadeIn(stage);
  const offset = between(card, deckOf(table));
  const side = offset.x < 0 ? 1 : -1;
  // All cards leave the deck at the size of a card in an opponent's hand, however large they are drawn at the end.
  const scale = Math.min(1, (24 * table.seatScale) / width);
  return arrive({ ...offset, turn: side * (order ? 26 : 16), scale }, stage, EASE.move, 0.22);
}

/** Thrown towards the middle of the table. */
export function thrown(table: TableLayout, card: Point, order: 0 | 1, stage: Stage, { still }: Manner): Motion {
  if (still) return fadeOut(stage);
  const offset = between(card, middleOf(table.board), FOLD_TRAVEL);
  return leave({ ...offset, turn: (offset.x < 0 ? -1 : 1) * (order ? 34 : 18), scale: 0.94 }, stage, EASE.chips, 0.35);
}

/** From the small backs beside the avatar to the open hand over it. The turn itself belongs to the card. */
export function turnedUp(closed: CardPlace, open: CardPlace, stage: Stage, { still }: Manner): Motion | null {
  if (still) return null;
  const origin = { x: 0, y: 0 };
  const offset = between(middleOfCard(origin, open), middleOfCard(origin, closed));
  return {
    frames: [{ transform: away({ ...offset, turn: closed.tilt, scale: closed.width / open.width }) }, { transform: HERE }],
    timing: timing(stage, EASE.move, 'backwards'),
  };
}

/** Board cards slide out as one packet to the place of the first one. From there each moves on to its own while it turns. */
export function laid(table: TableLayout, place: Point, packet: Point, slide: Stage, flip: Stage, { still }: Manner): Motion {
  if (still) return fadeIn(slide);
  const deck = between(place, deckOf(table));
  const together = away(between(place, packet));
  const ms = flip.at + flip.ms - slide.at;
  const share = (time: number): number => Math.min(1, (time - slide.at) / ms);
  return {
    frames: [
      { transform: away({ x: deck.x, y: deck.y * 0.8, turn: -5, scale: 0.7 }), opacity: 0, easing: EASE.move },
      { opacity: 1, offset: share(slide.at + slide.ms * 0.45), easing: 'linear' },
      { transform: together, offset: share(slide.at + slide.ms), easing: 'linear' },
      { transform: together, offset: share(flip.at), easing: EASE.move },
      { transform: HERE, opacity: 1 },
    ],
    timing: timing({ at: slide.at, ms }, 'linear', 'backwards'),
  };
}

/** Chips from a player's plate to the spot in front of it. */
export const paidIn = (spot: PilePlace, plate: Point, stage: Stage, { still }: Manner): Motion =>
  still ? fadeIn(stage) : arrive(between(spot, plate), stage, EASE.move, 0.2);

/** Chips to the player who gets them. They are gone once they have reached the plate. */
export const pushed = (spot: PilePlace, plate: Point, stage: Stage, { still }: Manner): Motion => (still ? fadeOut(stage) : leave(between(spot, plate), stage, EASE.chips, 0.86));

/** Chips onto a larger stack, which takes their place as soon as they are there. */
export const gathered = (spot: PilePlace, stack: PilePlace, stage: Stage, { still }: Manner): Motion =>
  still ? fadeOut(stage) : leave({ ...between(spot, stack), scale: stack.size / spot.size }, stage, EASE.chips, 1);

/** Something that is still needed in the next hand, like the dealer button. */
export const passedOn = (place: Point, last: Point, stage: Stage, { still }: Manner): Motion =>
  still
    ? fadeIn(stage)
    : { frames: [{ transform: away(between(place, last)) }, { transform: HERE }], timing: timing(stage, EASE.move, 'backwards') };

/** The cards of the last hand make room for the next one. */
export const cleared = (stage: Stage, { still }: Manner): Motion => (still ? fadeOut(stage) : leave({ x: 0, y: -14, scale: 0.96 }, stage, EASE.exit, 0));
