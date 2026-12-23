import type { KeyboardEvent } from 'react';
import type { ReviewedDecision } from '@/coach/types';
import type { AmountUnits } from '@/poker/format';
import { GRADE_WORDS, GradeGlyph } from '@/ui/kit';
import { formatAverageWithUnit, STREET_NAMES } from './words';

/** "River: Blunder, costs about 4 bb" */
export function describe({ facts, verdict }: ReviewedDecision, units: AmountUnits): string {
  const cost = verdict.loss > 0 ? `, costs about ${formatAverageWithUnit(verdict.loss, units)}` : '';
  return `${STREET_NAMES[facts.street]}: ${GRADE_WORDS[verdict.grade]}${cost}`;
}

interface DotProps {
  readonly decision: ReviewedDecision;
  readonly units: AmountUnits;
  readonly open: boolean;
  /** The one dot that the Tab key stops at. */
  readonly tabStop: boolean;
  readonly onOpen: () => void;
}

/** A decision as a graded dot. Belongs into a radiogroup with `onDotKeys`. */
export function Dot({ decision, units, open, tabStop, onOpen }: DotProps) {
  return (
    <button type="button" role="radio" aria-checked={open} aria-label={describe(decision, units)} tabIndex={tabStop ? 0 : -1} className="rv-dot" onClick={onOpen}>
      <GradeGlyph grade={decision.verdict.grade} size={20} />
    </button>
  );
}

/** Arrow keys, Home and End for a row of dots. */
export function onDotKeys(e: KeyboardEvent<HTMLElement>, at: number, count: number, onAt: (decision: number) => void): void {
  const targets: Record<string, number | undefined> = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: count - 1 };
  const to = targets[e.key];
  if (to === undefined || e.altKey || e.ctrlKey || e.metaKey) return;
  e.preventDefault();
  if (to < 0 || to >= count) return;
  onAt(to);
  e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus();
}
