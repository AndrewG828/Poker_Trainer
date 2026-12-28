import type { ReviewedDecision } from '@/coach/types';
import { costOf } from '@/coach/words';
import type { AmountUnits } from '@/poker/format';
import { GradeGlyph, GRADE_WORDS } from '@/ui/kit';
import { gradeWord } from '@/ui/review/words';
import type { DecisionMark } from './dockModel';
import { DockButton } from './DockButton';
import type { Guard } from './guard';
import { shortAmount } from './labels';
import { spoken } from './words';

interface MarksProps {
  readonly marks: readonly DecisionMark[];
  readonly units: AmountUnits;
  /** Some verdicts are still to come. */
  readonly isReviewing: boolean;
  readonly guard: Guard;
  readonly onDecision: (decision: ReviewedDecision) => void;
}

/** What the coach thinks of each decision of the hand. */
export function Marks({ marks, ...rest }: MarksProps) {
  return (
    <div className="dock-row dock-marks">
      {marks.length === 0 && <p className="dock-note">You had nothing to decide this time</p>}
      {marks.map((mark) => (
        <Mark key={mark.index} mark={mark} {...rest} />
      ))}
    </div>
  );
}

const STREETS = ['Preflop', 'Flop', 'Turn', 'River'] as const;

/** One decision: its grade, its street, and what it cost if it cost anything. */
function Mark({ mark: { street, decision }, units, isReviewing, guard, onDecision }: Omit<MarksProps, 'marks'> & { readonly mark: DecisionMark }) {
  const verdict = decision?.verdict;
  const words = verdict && GRADE_WORDS[verdict.grade];
  const cost = verdict ? costOf(verdict.lossBb, units.bb) : 0;
  return (
    <DockButton
      className="dock-mark"
      guard={guard}
      disabled={!decision || isReviewing}
      data-pending={(!decision && isReviewing) || undefined}
      aria-label={decision ? `${STREETS[street]}: ${gradeWord(decision)}${cost > 0 ? `, ${spoken(units)(-cost)}` : ''}` : undefined}
      icon={verdict ? <GradeGlyph grade={verdict.grade} size={18} /> : <span className="dock-pending" />}
      detail={cost > 0 ? shortAmount(-cost, units) : words ?? (isReviewing ? 'Grading' : 'No verdict')}
      onPress={() => decision && onDecision(decision)}
    >
      {street === 0 ? <>Pre<span className="dock-mark-end">flop</span></> : STREETS[street]}
    </DockButton>
  );
}
