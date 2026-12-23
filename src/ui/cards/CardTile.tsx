import { memo } from 'react';
import type { CSSProperties } from 'react';
import type { Card } from '@/poker/types';
import { SUIT_PATHS } from '@/ui/kit/icons';
import { cx } from '@/ui/kit/cx';
import { rankLabel, spokenCard, suitKey } from './geometry';
import './cards.css';

export interface CardTileProps {
  readonly card: Card;
  /** px, 16 to 30. The height is 1.36 times as much. */
  readonly width?: number;
  readonly dimmed?: boolean;
  readonly winning?: boolean;
  /** Set it when a parent already names the cards. */
  readonly decorative?: boolean;
  readonly deck?: 'four' | 'two';
  readonly className?: string;
}

/** A card for lists and sentences: a solid tile in the colour of its suit. */
export const CardTile = memo(function CardTile({ card, width = 22, dimmed, winning, decorative, deck, className }: CardTileProps) {
  const suit = suitKey(card);
  const rank = rankLabel(card);
  return (
    <span
      className={cx('c-tile', className)}
      data-suit={suit}
      data-deck={deck}
      data-dimmed={dimmed || undefined}
      data-winning={winning || undefined}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : spokenCard(card)}
      style={{ '--w': `${width}px` } as CSSProperties}
    >
      <span className="c-tile-rank" data-wide={rank.length > 1 || undefined}>
        {rank}
      </span>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d={SUIT_PATHS[suit]} />
      </svg>
    </span>
  );
});
