import { memo } from 'react';
import { Avatar } from '@/ui/kit';
import type { TableFormats } from './amounts';
import type { SeatPlace } from './layout';
import type { SeatLook } from './looks';
import type { SeatMoves } from './moves';
import type { SeatParts } from './parts';
import { placed, Plate } from './Plate';
import { TableCard } from './TableCard';
import type { TextSizes } from './text';

/** What every seat needs, the player's own included. */
export interface AnySeatProps extends SeatLook {
  readonly seat: number;
  /** Changes with every hand: then there are new cards, not other faces on the old ones. */
  readonly deal: string;
  /** The short name of the seat: "CO" */
  readonly position: string;
  readonly place: SeatPlace;
  readonly moves: SeatMoves;
  readonly text: TextSizes;
  readonly formats: TableFormats;
  readonly chanceMs: number;
  /** What a screen reader says about the seat. */
  readonly summary: string;
}

interface SeatProps extends AnySeatProps {
  readonly name: string;
  readonly colors: readonly [string, string];
  readonly parts: SeatParts;
  readonly onSeat?: (seat: number) => void;
  readonly isCovered: boolean;
}

/** For the outermost element of a seat: its place, and what it is called. */
export const seatProps = ({ side, pod }: SeatPlace, summary: string) => ({
  className: 'f-seat',
  'data-side': side,
  'aria-label': summary,
  // Cards on their way to a seat pass above the seats that are further away.
  style: { ...placed(pod), zIndex: 1 + pod.y },
});

/** An opponent: avatar, plate and two cards. All of it together is one thing to tap. */
export const Seat = memo(function Seat({ seat, deal, name, position, colors, place, parts, moves, summary, onSeat, isCovered, hand, first, second, firstMark, secondMark, isFolded, isTurn, ...line }: SeatProps) {
  const isOpen = hand === 'open';
  const cards = isOpen ? parts.faces : parts.backs;
  const outer = place.side === 'right' ? 'right' : 'left';
  const outside = seatProps(place, summary);
  const inside = (
    <>
      <span className="f-body" data-folded={isFolded || undefined} data-open={isOpen || undefined}>
        <span className="f-avatar" style={{ left: parts.avatar.x, top: parts.avatar.y }}>
          <Avatar name={name} colors={colors} size={parts.avatar.w} turn={isTurn && !isOpen} />
        </span>
        {hand !== 'none' && (
          <>
            <TableCard key={`${deal} 0`} card={first} place={cards[0]} motion={moves.cards[0]} turn={moves.turn?.[0]} mark={firstMark} />
            <TableCard key={`${deal} 1`} card={second} place={cards[1]} motion={moves.cards[1]} turn={moves.turn?.[1]} mark={secondMark} />
          </>
        )}
        <Plate {...line} isTurn={isTurn} spot={isOpen ? parts.open : parts.closed} counting={moves.stack} position={isOpen ? position : null} />
        {!isOpen && (
          <span className="f-badge" style={{ [outer]: parts.badge.out, top: parts.badge.y }}>
            {position}
          </span>
        )}
      </span>
      {moves.thrown?.map((motion, i) => <TableCard key={i} card={null} place={parts.backs[i]} motion={motion} />)}
    </>
  );
  return onSeat ? (
    <button type="button" {...outside} tabIndex={isCovered ? -1 : undefined} onClick={() => onSeat(seat)}>
      {inside}
    </button>
  ) : (
    <div role="img" {...outside}>
      {inside}
    </div>
  );
});
