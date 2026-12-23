import { memo } from 'react';
import type { HeroParts } from './parts';
import { Plate } from './Plate';
import { seatProps, type AnySeatProps } from './Seat';
import { TableCard } from './TableCard';

interface HeroSeatProps extends AnySeatProps {
  readonly parts: HeroParts;
}

/** The player: two large cards and a plate. */
export const HeroSeat = memo(function HeroSeat({ deal, position, place, parts, moves, formats, summary, first, second, firstMark, secondMark, isFolded, ...line }: HeroSeatProps) {
  return (
    <div role="img" {...seatProps(place, summary)}>
      {/* Faded as one: with two see-through cards the first one would shine through the second. */}
      <span className="f-hand" data-folded={isFolded || undefined}>
        <TableCard key={`${deal} 0`} card={first} place={parts.cards[0]} motion={moves.cards[0]} turn={moves.turn} mark={firstMark} />
        <TableCard key={`${deal} 1`} card={second} place={parts.cards[1]} motion={moves.cards[1]} turn={moves.turn} mark={secondMark} />
      </span>
      <Plate {...line} spot={parts.plate} formats={formats} counting={moves.stack} unit={formats.unit} badge={position} />
    </div>
  );
});
