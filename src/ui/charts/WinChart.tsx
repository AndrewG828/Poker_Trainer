import type { CSSProperties } from 'react';
import type { LuckPoint } from '@/brain/types';
import { formatPercent } from '@/poker/format';
import { CardRow } from '@/ui/cards/CardRow';
import { cx } from '@/ui/kit/cx';
import { useElementSize } from '@/ui/kit/hooks';
import { linePath } from './scale';
import type { Point } from './scale';
import './charts.css';

export interface WinChartProps {
  readonly points: readonly LuckPoint[];
  /** Height of the plot in px. */
  readonly height?: number;
  readonly className?: string;
}

const STREETS = ['Preflop', 'Flop', 'Turn', 'River'];
const PAD = 10;
/** Room for the axis on the left. The table under the plot has its line samples in the same column. */
const AXIS = 38;

/**
 * The chance to win, street by street: solid against everything the opponents could hold, dotted against what they
 * did hold. The numbers stand under their street, so nothing has to be tapped.
 */
export function WinChart({ points, height = 132, className }: WinChartProps) {
  const [box, { width }] = useElementSize<HTMLDivElement>();
  if (points.length === 0) return null;
  const at = (value: number, i: number): Point => ({ x: AXIS + ((i + 0.5) / points.length) * (width - AXIS), y: PAD + (1 - value) * (height - 2 * PAD) });
  const line = (pick: (p: LuckPoint) => number | null) => points.flatMap((p, i) => (pick(p) === null ? [] : [at(pick(p) as number, i)]));
  const range = line((p) => p.vsRange);
  const cards = line((p) => p.vsCards);
  const spoken = points.map((p) => `${STREETS[p.street]}: ${p.vsRange === null ? 'unknown' : formatPercent(p.vsRange)} against their range${p.vsCards === null ? '' : `, ${formatPercent(p.vsCards)} against their cards`}`);
  return (
    <figure className={cx('ch-win', className)} role="img" aria-label={`Chance to win. ${spoken.join('. ')}`}>
      <ul className="ch-legend">
        <li>
          <i className="ch-key-line" style={{ '--c': 'var(--data-1)' } as CSSProperties} />
          Against their range
        </li>
        {cards.length > 0 && (
          <li>
            <i className="ch-key-line" data-dotted="" style={{ '--c': 'var(--data-2)' } as CSSProperties} />
            Against their cards
          </li>
        )}
      </ul>
      <div ref={box} className="ch-win-plot" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            {[1, 0.5, 0].map((v) => {
              const y = Math.round(at(v, 0).y) + 0.5;
              return (
                <g key={v}>
                  <line x1={AXIS} x2={width} y1={y} y2={y} className="ch-gridline" data-zero={v === 0 || undefined} />
                  <text x="0" y={y + 4} className="ch-tick">
                    {v * 100}%
                  </text>
                </g>
              );
            })}
            <g className="ch-line-draw">
              <path d={linePath(cards)} className="ch-line-path" data-dotted="" stroke="var(--data-2)" />
              <path d={linePath(range)} className="ch-line-path" stroke="var(--data-1)" />
            </g>
            {cards.map((p) => (
              <circle key={p.x} cx={p.x} cy={p.y} r="4" fill="var(--data-2)" className="ch-dot" />
            ))}
            {range.map((p) => (
              <circle key={p.x} cx={p.x} cy={p.y} r="4.5" fill="var(--data-1)" className="ch-dot" />
            ))}
          </svg>
        )}
      </div>
      <ol className="ch-win-streets" aria-hidden="true">
        <li className="ch-win-keys">
          <i />
          {cards.length > 0 && <i />}
        </li>
        {points.map((p, i) => {
          const fresh = p.board.slice(points[i - 1]?.board.length ?? 0);
          return (
            <li key={p.street}>
              <span className="ch-win-cards">{fresh.length > 0 && <CardRow cards={fresh} width={18} gap={2} />}</span>
              <span className="ch-win-name">{STREETS[p.street]}</span>
              <b className="num">{p.vsRange === null ? '–' : formatPercent(p.vsRange)}</b>
              {cards.length > 0 && <span className="ch-win-real num">{p.vsCards === null ? '–' : formatPercent(p.vsCards)}</span>}
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
