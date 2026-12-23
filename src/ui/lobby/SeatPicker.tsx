import { useMemo, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { tick } from '@/game/haptics';
import { seededRng } from '@/poker/cards';
import { pickBots } from '@/store/bots';
import type { TableSetup } from '@/store/types';
import { Segmented } from '@/ui/kit';
import { chairAt, chairsFor, pointsBetween, setChair } from './seats';
import { PLAYERS, stakesName } from './setup';
import { TableDrawing } from './TableDrawing';

/** px around the middle of a chair that belong to it: a target of 44px, and a little more while the finger is on its way. */
const ON_CHAIR = 25;
const PASSING = 34;

const OPTIONS = PLAYERS.map((players) => ({ value: players, label: players, ariaLabel: `${players} players` }));

/** Not the people of the next table, who are drawn by lot, but people of the kind that will come. */
function guestsOf(opponents: TableSetup['opponents']): readonly (readonly [string, string])[] {
  return pickBots({ players: 8, opponents }, seededRng(11)).map((bot) => bot.colors);
}

interface SeatPickerProps {
  readonly setup: TableSetup;
  readonly onChange: (players: number) => void;
}

/**
 * How many people play. A tap on a chair fills or empties it, a finger that goes on along the table does the same
 * with every chair it passes. The row of numbers below is the quick way, and the one for keys and screen readers.
 */
export function SeatPicker({ setup: { players, bb, opponents }, onChange }: SeatPickerProps) {
  const [chosen, setChosen] = useState(() => chairsFor(players));
  // Chairs that were picked by hand stay where they are until the number changes from outside.
  const taken = chosen.length + 1 === players ? chosen : chairsFor(players);
  const colors = useMemo(() => guestsOf(opponents), [opponents]);
  /** One movement of a finger. What it has changed is kept here, because moves can come faster than renders. */
  const stroke = useRef<{ readonly sits: boolean; at: readonly [number, number]; taken: readonly number[] } | null>(null);

  const put = (chair: number | null) => {
    const held = stroke.current;
    if (!held || !chair) return; // the first chair is the player's own
    const next = setChair(held.taken, chair, held.sits);
    if (next === held.taken) return;
    held.taken = next;
    setChosen(next);
    onChange(next.length + 1);
    tick('detent');
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    const at = [e.clientX - box.left, e.clientY - box.top] as const;
    const chair = chairAt(...at, box.width, box.height, ON_CHAIR);
    if (!chair) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    stroke.current = { sits: !taken.includes(chair), at, taken };
    put(chair);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const held = stroke.current;
    if (!held) return;
    const box = e.currentTarget.getBoundingClientRect();
    const at = [e.clientX - box.left, e.clientY - box.top] as const;
    for (const [x, y] of pointsBetween(held.at, at, 10)) put(chairAt(x, y, box.width, box.height, PASSING));
    held.at = at;
  };
  const onPointerUp = () => {
    stroke.current = null;
  };

  return (
    <div className="l-seats">
      <TableDrawing
        taken={taken}
        colors={colors}
        showsFree
        className="l-table-live"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span className="l-count num">{players}</span>
        <span className="l-count-word">players</span>
        <span className="l-count-stakes num">{stakesName(bb)}</span>
      </TableDrawing>
      <Segmented label="Players" options={OPTIONS} value={players} onChange={onChange} className="l-numbers" />
    </div>
  );
}
