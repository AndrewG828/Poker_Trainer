import type { ReactNode } from 'react';
import type { AmountUnits } from '@/poker/format';
import { Badge } from '@/ui/kit';
import { gapTexts, spokenMoves } from './moves';
import { Swatch } from './PlayBars';
import type { Moves } from './useMoves';

interface MoveRowsProps extends Moves {
  readonly units: AmountUnits;
  /** Whom the moves are meant for, where they hold against these players only. */
  readonly caption?: ReactNode;
}

/** Stands above the moves of balanced play where the player did something else for a good reason: these players. */
export const Balanced = () => <p className="rv-moves-who">In balanced play</p>;

/** Best move, second best, and what the player did: the answer of the coach in two or three lines. */
export function MoveRows({ moves, level, units, caption }: MoveRowsProps) {
  if (moves.length === 0) return null;
  const gaps = gapTexts(moves, level, units);
  return (
    <div className="rv-moves">
      {caption}
      <p className="sr-only">{spokenMoves(moves, level, units)}</p>
      <dl aria-hidden="true">
        {moves.map(({ label, name, plays, mine, gap }, i) => (
          <div key={label} data-best={!gap || undefined} data-mine={mine || undefined}>
            <dt>{label}</dt>
            <dd>
              <Swatch colors={plays.map(({ color }) => color)} />
              <b>{name}</b>
              {mine && label !== 'You' && <Badge tone="strong">You</Badge>}
              {gap && <span className="num">{gaps[i]}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
