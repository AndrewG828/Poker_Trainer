import { memo, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, Ref } from 'react';
import type { Card } from '@/poker/types';
import { cx } from '@/ui/kit/cx';
import { SUIT_PATHS } from '@/ui/kit/icons';
import { EASE, FADE_MS, prefersStill } from '@/ui/kit/motion';
import { faceGeometry, rankLabel, spokenCard, suitKey } from './geometry';
import './cards.css';

export interface PlayingCardProps {
  /** null is a card nobody knows: always face down. */
  readonly card: Card | null;
  /** px. The height is 1.4 times as much. From 30 up, see CardTile for less. */
  readonly width: number;
  readonly faceDown?: boolean;
  /** Not part of the winning five. */
  readonly dimmed?: boolean;
  /** One of the winning five: rises and gets a gold ring. */
  readonly winning?: boolean;
  /** Overrides the deck of the app, for previews. */
  readonly deck?: 'four' | 'two';
  /** Length of the turn when `faceDown` changes. Default 240. */
  readonly flipMs?: number;
  readonly flipDelay?: number;
  /** Set it when a parent already names the cards. */
  readonly decorative?: boolean;
  readonly className?: string;
  readonly style?: CSSProperties;
  /** The outer element, for moving the card. */
  readonly ref?: Ref<HTMLDivElement>;
}

/** A playing card. Changing `faceDown` turns it over; everything else is a plain style change. */
export const PlayingCard = memo(function PlayingCard({
  card,
  width,
  faceDown = false,
  dimmed = false,
  winning = false,
  deck,
  flipMs = 240,
  flipDelay = 0,
  decorative = false,
  className,
  style,
  ref,
}: PlayingCardProps) {
  const down = faceDown || card === null;
  const [resting, setResting] = useState(down); // the side that is up while nothing moves
  const turning = resting !== down;
  const back = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const timing = useRef({ flipMs, flipDelay });

  useLayoutEffect(() => {
    timing.current = { flipMs, flipDelay };
  });
  useLayoutEffect(() => {
    if (!turning) return;
    const [leaving, arriving] = down ? [face.current, back.current] : [back.current, face.current];
    const flips = leaving && arriving ? turnOver(leaving, arriving, { duration: timing.current.flipMs, delay: timing.current.flipDelay }) : [];
    let current = true;
    Promise.all(flips.map((f) => f.finished)).then(
      () => current && setResting(down),
      () => {}, // cancelled below
    );
    return () => {
      current = false;
      flips.forEach((f) => f.cancel());
    };
  }, [turning, down]);

  // Only the visible side exists at rest: no hidden back, no 3D layer, nothing to composite.
  const showBack = down || turning;
  const showFace = card !== null && (!down || turning);
  return (
    <div
      ref={ref}
      className={cx('c-card', className)}
      data-deck={deck}
      data-dimmed={dimmed || undefined}
      data-winning={winning || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : down ? 'Face-down card' : spokenCard(card)}
      style={{ '--w': `${width}px`, ...style } as CSSProperties}
    >
      {showBack && <div ref={back} className="c-side c-back" data-small={width < 36 || undefined} />}
      {showFace && (
        <div ref={face} className="c-side c-face">
          <Face card={card} width={width} />
        </div>
      )}
    </div>
  );
});

function Face({ card, width }: { readonly card: Card; readonly width: number }) {
  const suit = suitKey(card);
  const rank = rankLabel(card);
  const g = faceGeometry(card, width);
  const place = (x: number, y: number, size: number) => `translate(${x - size / 2} ${y - size / 2}) scale(${size / 100})`;
  const ten = rank.length > 1;
  return (
    <svg viewBox="0 0 100 140" data-suit={suit} aria-hidden="true">
      {/* Tracking is added after the last digit too, which moves the middle by half of it. */}
      <text x={ten ? g.indexX - 2.9 : g.indexX} y={g.rankBaseline} fontSize={g.rankSize} letterSpacing={ten ? -5.8 : undefined}>
        {rank}
      </text>
      <path d={SUIT_PATHS[suit]} transform={place(g.indexX, g.smallSuit.y, g.smallSuit.size)} />
      <path d={SUIT_PATHS[suit]} transform={place(g.largeSuit.x, g.largeSuit.y, g.largeSuit.size)} />
    </svg>
  );
}

/**
 * Turns both sides together. Each side carries its own perspective, so no parent needs preserve-3d, which Safari
 * drops as soon as an ancestor has a filter. The shadow stays on the table and is as wide as the card looks from
 * above. The styles vanish with the animation.
 */
function turnOver(leaving: HTMLElement, arriving: HTMLElement, { duration, delay }: { readonly duration: number; readonly delay: number }): Animation[] {
  if (prefersStill()) {
    const timing = { duration: FADE_MS, delay, fill: 'backwards' } as const;
    return [arriving.animate([{ opacity: 0 }, { opacity: 1 }], timing), leaving.animate([{ opacity: 1 }, { opacity: 0 }], timing)];
  }
  const turn = (from: number, to: number): Keyframe[] =>
    [0, 0.5, 1].map((offset) => ({
      offset,
      transform: `perspective(640px) rotateY(${from + (to - from) * offset}deg) scale(${offset === 0.5 ? 1.06 : 1})`,
      backfaceVisibility: 'hidden',
    }));
  const timing = { duration, delay, easing: EASE.move, fill: 'both' } as const;
  const flips = [leaving.animate(turn(0, 180), timing), arriving.animate(turn(-180, 0), timing)];
  const shadow = leaving.parentElement?.animate(SHADOW_OF_TURN, { ...timing, pseudoElement: '::before' });
  return shadow ? [...flips, shadow] : flips;
}

const STEPS = 6;
const SHADOW_OF_TURN: Keyframe[] = Array.from({ length: STEPS + 1 }, (_, i) => ({ transform: `scaleX(${Math.abs(Math.cos((Math.PI * i) / STEPS))})` }));
