import type { ReactNode } from 'react';
import { cx } from './cx';
import type { Grade } from '@/coach/types';

export interface BadgeProps {
  readonly tone?: 'neutral' | 'strong' | 'gold' | 'good' | 'warn' | 'bad';
  readonly icon?: ReactNode;
  readonly className?: string;
  readonly children: ReactNode;
}

/** A small label: "Beta", "3 hands", a table position. */
export function Badge({ tone = 'neutral', icon, className, children }: BadgeProps) {
  return (
    <span className={cx('k-badge', className)} data-tone={tone}>
      {icon}
      {children}
    </span>
  );
}

/** The words that always stand next to a grade's colour. */
export const GRADE_WORDS: Readonly<Record<Grade, string>> = {
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

/** Glyphs drawn on a 20 × 20 grid. The question marks are text, star and tick are shapes. */
const GLYPHS: Readonly<Record<Grade, ReactNode>> = {
  best: <path d="M10 3.9l1.78 3.8 4.17.54-3.06 2.87.78 4.12L10 13.22l-3.67 2.01.78-4.12-3.06-2.87 4.17-.54Z" fill="currentColor" stroke="currentColor" strokeWidth=".8" strokeLinejoin="round" />,
  good: <path d="M5.7 10.5l3 3 5.7-6.4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />,
  inaccuracy: <GlyphText>?!</GlyphText>,
  mistake: <GlyphText>?</GlyphText>,
  blunder: <GlyphText>??</GlyphText>,
};

function GlyphText({ children }: { children: string }) {
  return (
    <text x="10" y="14.2" textAnchor="middle" fontSize="12" fontWeight="800" letterSpacing="-.3" fill="currentColor">
      {children}
    </text>
  );
}

export interface GradeGlyphProps {
  readonly grade: Grade;
  readonly size?: number;
  /** Set it when no word stands beside the glyph. */
  readonly label?: string;
}

/** The round grade mark alone, for timelines and lists that name the grade somewhere else. */
export function GradeGlyph({ grade, size = 20, label }: GradeGlyphProps) {
  return (
    <span className="k-grade-glyph" data-grade={grade} style={{ width: size, height: size }} role={label ? 'img' : undefined} aria-label={label}>
      <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
        {GLYPHS[grade]}
      </svg>
    </span>
  );
}

export interface GradeBadgeProps {
  readonly grade: Grade;
  readonly size?: 'sm' | 'md' | 'lg';
  /** Replaces the word, for example "Best play". */
  readonly children?: ReactNode;
}

/** Glyph and word. Colour alone never carries a grade. */
export function GradeBadge({ grade, size = 'md', children = GRADE_WORDS[grade] }: GradeBadgeProps) {
  return (
    <span className="k-grade" data-grade={grade} data-size={size}>
      <GradeGlyph grade={grade} size={{ sm: 16, md: 20, lg: 28 }[size]} />
      <span>{children}</span>
    </span>
  );
}
