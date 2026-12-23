import { memo } from 'react';
import type { Cents, TableView } from '@/poker/types';
import type { TableFormats } from './amounts';
import { Count } from './Count';
import type { Box } from './layout';
import { useMotion } from './motion';
import type { PotMoves } from './moves';
import { Piles } from './Piles';
import { placed } from './Plate';

interface PotProps {
  readonly box: Box;
  /** Everything in the middle, the bets in front of the players included. */
  readonly amount: Cents;
  /** Without those bets: this is what lies beside the label. */
  readonly collected: Cents;
  readonly moves: PotMoves | null;
  readonly bb: Cents;
  readonly formats: TableFormats;
}

export const Pot = memo(function Pot({ box, amount, collected, moves, bb, formats }: PotProps) {
  const place = useMotion<HTMLDivElement>(moves?.shift ?? null);
  const label = useMotion<HTMLSpanElement>(moves?.label ?? null);
  return (
    <div ref={place} className="f-pot" style={placed(box)}>
      <Piles piles={moves?.piles} amount={collected} bb={bb} height={box.h} />
      <span ref={label} className="f-amount">
        <span className="f-word">Pot </span>
        <Count value={moves?.shown ?? amount} format={formats.bet} step={formats.step} counting={moves?.counting ?? null} />
        {formats.unit && <span className="f-unit">{formats.unit}</span>}
      </span>
    </div>
  );
});

interface SidePotsProps {
  readonly box: Box;
  /** Main pot first. */
  readonly pots: TableView['pots'];
  readonly formats: TableFormats;
}

/** More side pots than this are only counted and added up. */
const LISTED = 3;

/** "Main 135  Side 62.5 · 100" */
export const SidePots = memo(function SidePots({ box, pots, formats }: SidePotsProps) {
  const [main, ...sides] = pots.map(({ amount }) => amount);
  const isListed = sides.length <= LISTED;
  const [first, ...others] = formats.parts([main, ...(isListed ? sides : [sides.reduce((sum, amount) => sum + amount, 0)])]);
  return (
    <div className="f-side-pots" style={placed(box)}>
      <span>
        Main <b className="num">{first}</b>
      </span>
      <span>
        {isListed ? 'Side ' : `${sides.length} side pots `}
        <b className="num">{others.join(' · ')}</b>
      </span>
    </div>
  );
});
