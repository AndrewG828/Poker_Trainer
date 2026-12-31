import type { MouseEvent } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { ChevronRightIcon, EyeIcon } from '@/ui/kit';
import { gainOf } from './reads';
import { advice, briefAdvice, formatAverageWithUnit, spokenAdvice } from './words';

interface ReadLineProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
  /** It stands above the moves, which say all but whom they are meant for. */
  readonly isCaption?: boolean;
  readonly onOpen: (e: MouseEvent) => void;
}

/** Goes beyond balanced play, in one line: "Against Otis: bet bigger +2.4 bb". Leads to the full review. */
export function ReadLine({ decision, units, isCaption = false, onOpen }: ReadLineProps) {
  const gain = gainOf(decision);
  const note = decision.reads;
  if (!note || gain === null) return null;
  return (
    <button type="button" className="rv-read-line" aria-label={spokenAdvice(note, gain, units)} onClick={onOpen}>
      <EyeIcon size={18} />
      {/* Of two texts the second shows if there is room for all of it, otherwise the first. */}
      {isCaption ? (
        <span className="rv-read-who">Against {note.who}</span>
      ) : (
        <span className="rv-fit">
          <span className="rv-fit">
            <span>{note.headline}</span>
            <span>{briefAdvice(note)}</span>
          </span>
          <span>{advice(note)}</span>
        </span>
      )}
      {gain > 0 && !isCaption && <span className="num">{formatAverageWithUnit(gain, units, { sign: true })}</span>}
      <ChevronRightIcon size={14} />
    </button>
  );
}
