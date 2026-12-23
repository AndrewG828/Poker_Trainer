import { memo, useMemo } from 'react';
import type { Card } from '@/poker/types';
import { spokenCard } from '@/ui/cards';
import type { TableLayout } from './layout';
import { markIn } from './looks';
import { laid, middleOfCard } from './motion';
import { boardPlaces } from './parts';
import { placed } from './Plate';
import type { Scene } from './scene';
import { TableCard } from './TableCard';

interface BoardProps {
  /** Changes with every hand. */
  readonly deal: string;
  readonly cards: readonly Card[];
  readonly winningCards: readonly Card[];
  readonly table: TableLayout;
  readonly times: Scene['times'];
  readonly pace: Scene['pace'];
}

/** Five faint places, and the cards that lie on them. */
export const Board = memo(function Board({ deal, cards, winningCards, table, times, pace }: BoardProps) {
  const { board } = table;
  const places = useMemo(() => boardPlaces(board), [board]);
  const motions = useMemo(() => {
    const slide = times?.slide;
    if (!slide || !pace) return [];
    const firstNew = cards.length - times.flips.length;
    return cards.map((_, i) => {
      const flip = times.flips[i - firstNew];
      return flip ? laid(table, middleOfCard(board, places[i]), middleOfCard(board, places[firstNew]), slide, flip, pace) : null;
    });
  }, [cards, table, board, places, times, pace]);
  const firstNew = cards.length - (times?.flips.length ?? 0);
  return (
    <div className="f-board" role="img" aria-label={cards.length > 0 ? `Board: ${cards.map(spokenCard).join(', ')}` : 'No cards on the board yet'} style={placed(board)}>
      {places.map(({ x, y, width }, i) => (
        <span key={i} className="f-place" style={{ left: x, top: y, width, height: board.h }} />
      ))}
      {cards.map((card, i) => (
        // In a packet the first card lies on top, and the others come out from under it.
        <div key={`${deal} ${i}`} style={{ zIndex: cards.length - i }}>
          <TableCard card={card} place={places[i]} motion={motions[i]} turn={times?.flips[i - firstNew]} mark={markIn({ winningCards }, card)} />
        </div>
      ))}
    </div>
  );
});
