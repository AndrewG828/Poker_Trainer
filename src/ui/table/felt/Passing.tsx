/** Things that are only there while they move: chips on their way to a winner, and the cards of the last hand. */
import { useMemo } from 'react';
import { HERO } from '@/poker/rules';
import type { TableView } from '@/poker/types';
import { markIn, seatLook } from './looks';
import { appearAfter, cleared, useMotion } from './motion';
import { potStack, winnings, type Drawing } from './moves';
import { boardPlaces, heroParts, seatParts } from './parts';
import { Piles } from './Piles';
import type { Scene } from './scene';
import { TableCard } from './TableCard';

/** A pot on its way to its winners. */
export function Winnings({ scene, drawing }: { readonly scene: Scene; readonly drawing: Drawing }) {
  const { table } = drawing;
  const piles = useMemo(() => winnings(scene, drawing), [scene, drawing]);
  const from = potStack(scene, drawing);
  const start = scene.times?.award?.at ?? 0;
  // Until they leave they are still the stack beside the label.
  const box = useMotion<HTMLDivElement>(useMemo(() => appearAfter({ at: 0, ms: start }, { still: false }), [start]));
  return (
    <div ref={box} className="f-passing" aria-hidden="true" style={{ left: from.x - from.size / 2, top: table.pot.y }}>
      <Piles piles={piles} bb={scene.now.config.bb} height={table.pot.h} />
    </div>
  );
}

interface LastHandProps {
  readonly before: TableView;
  /** As in `FeltProps`. */
  readonly open: boolean;
  readonly scene: Scene;
  readonly drawing: Drawing;
}

/** The cards of the last hand, on their way out while the blinds of the next one are posted. They keep the look they had. */
export function LastHand({ before, open, scene, drawing: { table } }: LastHandProps) {
  const { times, pace } = scene;
  const stage = times?.chips;
  // All as one: cards that fade each for itself shine through each other.
  const box = useMotion<HTMLDivElement>(useMemo(() => (stage && pace ? cleared(stage, pace) : null), [stage, pace]));
  const atRest: Scene = { ...scene, now: before, before: null, times: null };
  const { board } = table;
  return (
    <div ref={box} className="f-passing" aria-hidden="true" style={{ inset: 0 }}>
      <div className="f-board" style={{ left: board.x, top: board.y }}>
        {before.board.map((card, i) => (
          <TableCard key={i} card={card} place={boardPlaces(board)[i]} mark={markIn(before, card)} />
        ))}
      </div>
      {before.seats.map(({ seat }) => {
        const { hand, isFolded, first, second, firstMark, secondMark } = seatLook(atRest, seat, { open, chances: null });
        if (hand === 'none') return null;
        const place = table.seats[seat];
        const places = seat === HERO ? heroParts(table).cards : seatParts(table, place)[hand === 'open' ? 'faces' : 'backs'];
        return (
          <div key={seat} className="f-hand" data-folded={isFolded || undefined} style={{ left: place.pod.x, top: place.pod.y }}>
            <TableCard card={first} place={places[0]} mark={firstMark} />
            <TableCard card={second} place={places[1]} mark={secondMark} />
          </div>
        );
      })}
    </div>
  );
}
