import type { ReactNode } from 'react';
import { cx } from './cx';
import { TrendDownIcon, TrendUpIcon } from './icons';

export interface StatTileProps {
  readonly label: string;
  /** The number, big. */
  readonly value: ReactNode;
  /** Small unit after the number. */
  readonly unit?: string;
  /** Second line: what the number is measured against. */
  readonly detail?: ReactNode;
  /** Change since the last period. The sign picks the arrow, `better` says whether that is good. */
  readonly delta?: { readonly value: number; readonly text: string; readonly better: 'up' | 'down' | 'neutral' };
  /**
   * A Sparkline or a ring at the right. Left out where the number needs the room: in half the width of a phone
   * a Sparkline of 72px fits beside "7.4", but not beside "7.4 bb/100".
   */
  readonly graphic?: ReactNode;
  readonly className?: string;
}

/** One number with its name. The number is the brightest thing on it. */
export function StatTile({ label, value, unit, detail, delta, graphic, className }: StatTileProps) {
  const good = delta && delta.better !== 'neutral' && delta.value !== 0 ? (delta.value > 0) === (delta.better === 'up') : undefined;
  return (
    <div className={cx('k-tile k-surface', className)}>
      <div className="k-tile-label">{label}</div>
      <div className="k-tile-row">
        <div className="k-tile-value">
          {value}
          {unit && <span className="k-tile-unit"> {unit}</span>}
        </div>
        {graphic}
      </div>
      {(delta || detail !== undefined) && (
        <div className="k-tile-detail">
          {delta && (
            <span className="k-tile-delta" data-good={good}>
              {delta.value > 0 && <TrendUpIcon size={14} />}
              {delta.value < 0 && <TrendDownIcon size={14} />}
              {delta.text}
            </span>
          )}
          {detail}
        </div>
      )}
    </div>
  );
}
