import type { Grade } from '@/coach/types';
import { formatMix, mixPercents, percentText } from '@/poker/percents';
import { GRADE_WORDS, GradeGlyph } from '@/ui/kit/Badge';
import { cx } from '@/ui/kit/cx';
import { GRADE_ORDER } from './palette';
import { formatNumber } from './scale';
import './charts.css';

interface GradesProps {
  /** Number of decisions with each grade. */
  readonly byGrade: Readonly<Record<Grade, number>>;
  readonly className?: string;
}

/** px across, and px from the outer edge of the ring to the inner one. */
const SIZE = 116;
const STROKE = 12;
const RADIUS = (SIZE - STROKE) / 2;
const LENGTH = 2 * Math.PI * RADIUS;

/** Best and good, the first two grades. In the middle of the ring stands what their rows in the legend add up to. */
function goodShare(counts: readonly number[], total: number): string {
  const [best, good] = mixPercents(counts);
  const right = counts[0] + counts[1];
  return percentText(best + good, right, total - right);
}

/** Share of good decisions, with every grade as a part of the ring. */
function DecisionRing({ byGrade }: Pick<GradesProps, 'byGrade'>) {
  const counts = GRADE_ORDER.map((grade) => byGrade[grade]);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const good = total > 0 ? goodShare(counts, total) : null;
  const present = GRADE_ORDER.filter((g) => byGrade[g] > 0);
  const gap = present.length > 1 ? 2.5 : 0;
  let from = 0;
  return (
    <div className="ch-ring" style={{ width: SIZE, height: SIZE }} role="img" aria-label={good ? `${good} good decisions out of ${total}` : 'No decisions yet'}>
      <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        {total === 0 && <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="var(--surface-2)" strokeWidth={STROKE} />}
        {present.map((grade) => {
          const part = (byGrade[grade] / total) * LENGTH;
          const start = from;
          from += part;
          return (
            <circle
              key={grade}
              data-grade={grade}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={RADIUS}
              fill="none"
              stroke="var(--grade)"
              strokeWidth={STROKE}
              strokeDasharray={`${Math.max(1.5, part - gap)} ${LENGTH}`}
              strokeDashoffset={-start - gap / 2}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
            />
          );
        })}
      </svg>
      <div className="ch-ring-center" style={{ fontSize: SIZE * 0.235 }}>
        {good ?? '–'}
        <span>good</span>
      </div>
    </div>
  );
}

/** The table that belongs to the ring: mark, word, count, share. */
export function GradeLegend({ byGrade, className }: GradesProps) {
  const counts = GRADE_ORDER.map((grade) => byGrade[grade]);
  const isEmpty = counts.every((count) => count === 0);
  const percents = formatMix(counts);
  return (
    <ul className={cx('ch-grades', className)}>
      {GRADE_ORDER.map((grade, i) => (
        <li key={grade}>
          <GradeGlyph grade={grade} size={18} />
          <span>{GRADE_WORDS[grade]}</span>
          <b className="num">{formatNumber(counts[i])}</b>
          <span className="num t-2">{isEmpty ? '–' : percents[i]}</span>
        </li>
      ))}
    </ul>
  );
}

/** Ring and table side by side, or one above the other where there is no room for both. */
export function DecisionSummary({ byGrade, className }: GradesProps) {
  return (
    <div className={cx('ch-decisions', className)}>
      <DecisionRing byGrade={byGrade} />
      <GradeLegend byGrade={byGrade} />
    </div>
  );
}
