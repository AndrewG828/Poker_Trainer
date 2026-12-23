import { memo, useLayoutEffect, useState } from 'react';
import type { Stage } from '@/game/timeline';
import type { Card } from '@/poker/types';
import { PlayingCard } from '@/ui/cards';
import type { Mark } from './looks';
import { useMotion, type Motion } from './motion';
import type { CardPlace } from './parts';

interface TableCardProps {
  /** Null for a card that may not be seen. */
  readonly card: Card | null;
  readonly place: CardPlace;
  /** Brings the card to its place. */
  readonly motion?: Motion | null;
  /** When it turns over. A card that is new on the table lies face down until then. */
  readonly turn?: Stage | null;
  readonly mark?: Mark;
}

/** A card in its place on the table. The place moves, the card inside it turns. */
export const TableCard = memo(function TableCard({ card, place, motion = null, turn = null, mark = null }: TableCardProps) {
  const [isLaidDown, setIsLaidDown] = useState(turn !== null);
  const spot = useMotion<HTMLDivElement>(motion);

  useLayoutEffect(() => setIsLaidDown(false), []);
  useLayoutEffect(() => {
    const node = spot.current;
    if (!turn || !node) return;
    // The movement was cut short, or its last frame is still to come.
    return () => node.getAnimations({ subtree: true }).forEach((turning) => turning.finish());
  }, [turn, spot]);

  return (
    <div ref={spot} className="f-card" style={{ left: place.x, top: place.y }}>
      <PlayingCard
        card={card}
        width={place.width}
        faceDown={isLaidDown}
        flipMs={turn?.ms ?? 0}
        flipDelay={turn?.at ?? 0}
        winning={mark === 'winning'}
        dimmed={mark === 'dimmed'}
        decorative
        style={{ rotate: `${place.tilt}deg` }}
      />
    </div>
  );
});
