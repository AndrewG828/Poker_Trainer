import { GRADE_WORDS, GradeGlyph, Pill } from '@/ui/kit';
import type { VerdictPillProps } from './types';
import { useUnits } from './useUnits';
import { Cost } from './Verdict';
import { STREET_NAMES } from './words';
import './review.css';

/** The verdict on one decision in a line, for the table. */
export function VerdictPill({ decision, bb, onClick }: VerdictPillProps) {
  const units = useUnits(bb);
  const { facts, verdict } = decision;
  return (
    <Pill className="rv-pill" icon={<GradeGlyph grade={verdict.grade} size={20} />} onClick={onClick}>
      <span className="sr-only">{STREET_NAMES[facts.street]}: </span>
      {GRADE_WORDS[verdict.grade]}
      <Cost decision={decision} units={units} />
    </Pill>
  );
}
