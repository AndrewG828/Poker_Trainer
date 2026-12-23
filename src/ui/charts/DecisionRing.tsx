import type { Grade } from '@/coach/types';
import { GRADE_WORDS, GradeGlyph } from '@/ui/kit/Badge';
import { cx } from '@/ui/kit/cx';
import { GRADE_ORDER } from './palette';
import { formatMix, mixPercents, percentText } from './percents';
import { formatNumber } from './scale';
import './charts.css';

export interface DecisionRingProps {
  /** Number of decisions with each grade. */
  readonly byGrade: Readonly<Record<Grade, number>>;
  readonly size?: number;
  readonly stroke?: number;
  /** Under the number in the middle. */
  readonly caption?: string;
  readonly className?: string;
}

/** Best and good, the first two grades. In the middle of the ring stands what their rows in the legend add up to. */
function goodShare(counts: readonly number[], total: number): string {
  const [best, good] = mixPercents(counts);
  const right = counts[0] + counts[1];
  return percentText(best + good, right, total - right);
}

/** Share of good decisions, with every grade as a part of the ring. */
export function DecisionRing({ byGrade, size = 132, stroke = 13, caption = 'good', className }: DecisionRingProps) {
  const counts = GRADE_ORDER.map((grade) => byGrade[grade]);
  const total = counts.reduce((sum, count) => sum + count, 0);
  const good = total > 0 ? goodShare(counts, total) : null;
  const r = (size - stroke) / 2;
  const length = 2 * Math.PI * r;
  const present = GRADE_ORDER.filter((g) => byGrade[g] > 0);
  const gap = present.length > 1 ? 2.5 : 0;
  let from = 0;
  return (
    <div className={cx('ch-ring', className)} style={{ width: size, height: size }} role="img" aria-label={good ? `${good} good decisions out of ${total}` : 'No decisions yet'}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        {total === 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />}
        {present.map((grade) => {
          const part = (byGrade[grade] / total) * length;
          const start = from;
          from += part;
          return (
            <circle
              key={grade}
              data-grade={grade}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke="var(--grade)"
              strokeWidth={stroke}
              strokeDasharray={`${Math.max(1.5, part - gap)} ${length}`}
              strokeDashoffset={-start - gap / 2}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
        })}
      </svg>
      <div className="ch-ring-center" style={{ fontSize: size * 0.235 }}>
        {good ?? '–'}
        <span>{caption}</span>
      </div>
    </div>
  );
}

export interface GradeLegendProps {
  readonly byGrade: Readonly<Record<Grade, number>>;
  readonly className?: string;
}

/** The table that belongs to the ring: mark, word, count, share. */
export function GradeLegend({ byGrade, className }: GradeLegendProps) {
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
export function DecisionSummary({ byGrade, className }: GradeLegendProps) {
  return (
    <div className={cx('ch-decisions', className)}>
      <DecisionRing byGrade={byGrade} size={116} stroke={12} />
      <GradeLegend byGrade={byGrade} />
    </div>
  );
}
