import type { CSSProperties, ReactNode } from 'react';
import { formatPercent } from '@/poker/format';
import { cx } from '@/ui/kit/cx';
import { formatMix } from './percents';
import './charts.css';

export interface BarItem {
  readonly key: string;
  readonly label: ReactNode;
  /** 0..1, or null without data. */
  readonly you: number | null;
  readonly target?: number | null;
  /** Small text under the bar. */
  readonly note?: ReactNode;
  /** Word at the end of the first line, for example a Badge saying "too high". */
  readonly verdict?: ReactNode;
}

export interface BarListProps {
  readonly items: readonly BarItem[];
  /** Value at the right end of the track. Default 1. */
  readonly max?: number;
  readonly format?: (value: number) => string;
  /** The items are the parts of one whole: their percents add up to 100. Leave `format` alone then. */
  readonly whole?: boolean;
  /** Explains bar and tick above the list. Default: when any item has a target. */
  readonly legend?: boolean;
  readonly youWord?: string;
  readonly targetWord?: string;
  readonly className?: string;
}

/** Horizontal bars, one per line: you as the bar, balanced play as the tick. */
export function BarList({ items, max = 1, format = formatPercent, whole = false, legend, youWord = 'You', targetWord = 'Balanced play', className }: BarListProps) {
  const compares = items.some((item) => typeof item.target === 'number');
  const write = (values: readonly number[]) => (whole ? formatMix(values) : values.map(format));
  const yours = write(items.map(({ you }) => you ?? 0));
  const theirs = write(items.map(({ target }) => target ?? 0));
  const at = (v: number) => Math.min(1, Math.max(0, v / max));
  return (
    <div className={cx('ch-bars', className)}>
      {(legend ?? compares) && (
        <ul className="ch-legend" aria-hidden="true">
          <li>
            <i style={{ background: 'var(--data-1)' }} />
            {youWord}
          </li>
          <li>
            <i className="ch-bars-tickkey" />
            {targetWord}
          </li>
        </ul>
      )}
      <ul className="ch-bars-list">
        {items.map(({ key, label, you, target = null, note, verdict }, i) => (
          <li key={key}>
            <div className="ch-bars-head">
              <span className="ch-bars-label">{label}</span>
              {verdict}
              <span className="ch-bars-values num">
                {you === null ? <span className="t-2">no data</span> : <b>{yours[i]}</b>}
                {target !== null && <span className="t-2"> / {theirs[i]}</span>}
              </span>
            </div>
            <div className="ch-bars-track" style={{ '--v': you === null ? 0 : at(you), '--t': target === null ? 0 : at(target) } as CSSProperties} aria-hidden="true">
              {you !== null && <span className="ch-bars-fill" />}
              {target !== null && <span className="ch-bars-target" />}
            </div>
            {note !== undefined && <p className="ch-bars-note">{note}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}
