import { memo } from 'react';
import type { CSSProperties } from 'react';
import type { Card } from '@/poker/types';
import { cx } from '@/ui/kit/cx';
import { CardTile } from './CardTile';
import { spokenCard, TILE_BELOW } from './geometry';
import { PlayingCard } from './PlayingCard';
import './cards.css';

export interface CardRowProps {
  /** null draws the outline of a card that is still to come. */
  readonly cards: readonly (Card | null)[];
  /** px per card. Under 30 the cards become solid tiles. */
  readonly width: number;
  /** px between cards. Negative values overlap them, later cards on top. Default: a tenth of the width. */
  readonly gap?: number;
  /** Cards that won. All others are dimmed as soon as there is one. */
  readonly winning?: readonly Card[];
  readonly deck?: 'four' | 'two';
  /** Read out before the cards: "Board". */
  readonly label?: string;
  readonly className?: string;
}

/** Cards side by side: a hand, a board, a line of a hand history. */
export const CardRow = memo(function CardRow({ cards, width, gap = Math.max(2, Math.round(width * 0.1)), winning, deck, label, className }: CardRowProps) {
  if (cards.length === 0) return null;
  const names = cards.filter((c) => c !== null).map(spokenCard);
  const shared = (card: Card) => ({
    card,
    width,
    deck,
    decorative: true,
    winning: winning?.includes(card),
    dimmed: winning !== undefined && winning.length > 0 && !winning.includes(card),
  });
  return (
    <span
      className={cx('c-row', className)}
      role="img"
      aria-label={[label, names.join(', ') || 'no cards'].filter(Boolean).join(': ')}
      style={{ '--w': `${width}px`, '--gap': `${gap}px` } as CSSProperties}
    >
      {cards.map((card, i) =>
        card === null ? (
          <span key={`empty-${i}`} className="c-slot" data-tile={width < TILE_BELOW || undefined} />
        ) : width < TILE_BELOW ? (
          <CardTile key={card} {...shared(card)} />
        ) : (
          <PlayingCard key={card} {...shared(card)} />
        ),
      )}
    </span>
  );
});
