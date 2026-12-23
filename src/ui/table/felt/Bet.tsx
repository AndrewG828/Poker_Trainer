import { memo } from 'react';
import type { Cents } from '@/poker/types';
import type { TableFormats } from './amounts';
import { Count } from './Count';
import type { SeatPlace } from './layout';
import { useMotion } from './motion';
import type { PileMoves } from './moves';
import { Piles } from './Piles';
import { placed } from './Plate';

interface BetProps {
  readonly place: SeatPlace;
  readonly amount: Cents;
  readonly moves: PileMoves | null;
  readonly bb: Cents;
  readonly formats: TableFormats;
}

/** What a player has put in on this street: a stack of chips and the amount, on the table side of the seat. */
export const Bet = memo(function Bet({ place: { side, bet: box }, amount, moves, bb, formats }: BetProps) {
  const label = useMotion<HTMLSpanElement>(moves?.label ?? null);
  return (
    <div className="f-bet" data-side={side} aria-hidden="true" style={placed(box)}>
      <Piles piles={moves?.piles} amount={amount} bb={bb} height={box.h} />
      <span ref={label} className="f-amount">
        <Count value={moves?.shown ?? amount} format={formats.bet} step={formats.step} counting={moves?.counting ?? null} />
      </span>
    </div>
  );
});
