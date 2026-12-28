import { useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import { cx } from '@/ui/kit/cx';
import { useElementSize, useHasKeys } from '@/ui/kit/hooks';
import { decimalsOf, formatNumber, linePath, nearestIndex, niceTicks, thin } from './scale';
import './charts.css';

interface LineSeries {
  readonly label: string;
  /** Any CSS colour. Use --data-1 for the main series and --data-2 for the one it is compared with. */
  readonly color: string;
  /** A value that is no finite number is left out of the line. */
  readonly values: readonly number[];
  /** Tints the space between the line and zero. For one series at most. */
  readonly area?: boolean;
  readonly dotted?: boolean;
}

interface LineChartProps {
  /** One or two series of the same length. */
  readonly series: readonly LineSeries[];
  /** Position of each value, ascending. Default: 1, 2, 3 … */
  readonly x?: readonly number[];
  /** Height of the plot in px, without the read-out above it. */
  readonly height?: number;
  readonly formatX?: (x: number) => string;
  /** For the read-out. Default: "−1,250", with as many decimals as the axis needs. */
  readonly formatY?: (y: number) => string;
  /** For the axis, where short is better. Default: formatY. */
  readonly formatTick?: (y: number, decimals: number) => string;
  /** Keeps zero in view and draws it stronger. Default true. */
  readonly zero?: boolean;
  /** What the chart shows, for screen readers. */
  readonly label: string;
  readonly className?: string;
}

const TOP = 8;
const BOTTOM = 24;

/**
 * A line over time. The values stand above the plot, where no finger hides them: at rest the latest ones, while
 * pressing, dragging or using the arrow keys those under the crosshair.
 */
export function LineChart({ series, x, height = 180, formatX = formatNumber, formatY, formatTick = formatY, zero = true, label, className }: LineChartProps) {
  const [box, { width }] = useElementSize<HTMLDivElement>();
  const hasKeys = useHasKeys();
  const [picked, setPicked] = useState<number | null>(null);
  const [spoken, setSpoken] = useState(false);
  const fade = useId();
  const count = series[0]?.values.length ?? 0;
  const xs = useMemo(() => x ?? Array.from({ length: count }, (_, i) => i + 1), [x, count]);

  const plot = useMemo(() => {
    const values = series.flatMap((s) => s.values).filter(Number.isFinite);
    if (zero) values.push(0);
    const ticks = niceTicks(values.reduce((a, b) => Math.min(a, b), Infinity), values.reduce((a, b) => Math.max(a, b), -Infinity), height < 140 ? 3 : 4);
    const [low, high] = [ticks[0], ticks[ticks.length - 1]];
    const decimals = decimalsOf(ticks);
    const names = ticks.map((t) => (formatTick ?? formatNumber)(t, decimals));
    const gutter = Math.max(...names.map((name) => name.length)) * 7 + 10;
    const right = Math.max(1, width - gutter);
    const span = xs[count - 1] - xs[0] || 1;
    const atX = (v: number) => 2 + ((v - xs[0]) / span) * (right - 6);
    const atY = (v: number) => TOP + ((high - v) / (high - low)) * (height - TOP - BOTTOM);
    const lines = series.map((s) => {
      const points = s.values.map((v, i) => ({ x: atX(xs[i]), y: atY(v) }));
      const known = points.filter((p) => Number.isFinite(p.y));
      const path = linePath(thin(known, Math.max(60, Math.round(right))).map((i) => known[i]));
      const base = atY(low <= 0 && high >= 0 ? 0 : low);
      const area = known.length > 0 ? `${path}L${known[known.length - 1].x.toFixed(1)} ${base.toFixed(1)}L${known[0].x.toFixed(1)} ${base.toFixed(1)}Z` : '';
      return { path, area, points, base };
    });
    return { ticks: ticks.map((t, i) => ({ y: atY(t), name: names[i], zero: t === 0 })), decimals, right, lines, screenX: xs.map(atX) };
  }, [series, xs, count, width, height, zero, formatTick]);

  if (count < 2) return null;
  const at = picked === null ? count - 1 : Math.min(picked, count - 1);
  const write = (y: number) => (Number.isFinite(y) ? (formatY ?? formatNumber)(y, plot.decimals) : '–');

  const follow = (e: PointerEvent<HTMLElement>) => {
    const area = e.currentTarget.getBoundingClientRect();
    setSpoken(false);
    setPicked(nearestIndex(plot.screenX, e.clientX - area.left));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const stride = e.shiftKey ? Math.max(1, Math.round(count / 10)) : 1;
    const target = { ArrowLeft: at - stride, ArrowRight: at + stride, Home: 0, End: count - 1 }[e.key];
    const leaves = e.key === 'Escape' && picked !== null; // a sheet around the chart stays open
    if (target === undefined && !leaves) return;
    e.preventDefault();
    setSpoken(true);
    setPicked(target === undefined ? null : Math.min(count - 1, Math.max(0, target)));
  };
  const readout = `${formatX(xs[at])}: ${series.map((s) => `${s.label} ${write(s.values[at])}`).join(', ')}`;

  return (
    <figure className={cx('ch-line', className)}>
      <div className="ch-line-head" aria-hidden="true">
        {series.map((s) => (
          <div key={s.label}>
            <span className="ch-line-key">
              <i data-dotted={s.dotted || undefined} style={{ '--c': s.color } as CSSProperties} />
              {s.label}
            </span>
            <b className="num">{write(s.values[at])}</b>
          </div>
        ))}
        <span className="ch-line-x num">{formatX(xs[at])}</span>
      </div>
      <div
        ref={box}
        className="ch-line-plot"
        style={{ height }}
        role="group"
        aria-label={`${label}. ${readout}.${hasKeys ? ' Use the arrow keys to read other points.' : ''}`}
        tabIndex={0}
        data-own-drag=""
        onPointerDown={follow}
        onPointerMove={(e) => (e.pointerType === 'mouse' || picked !== null) && follow(e)}
        onPointerUp={(e) => e.pointerType !== 'mouse' && setPicked(null)}
        onPointerCancel={() => setPicked(null)}
        onPointerLeave={() => setPicked(null)}
        onBlur={() => setPicked(null)}
        onKeyDown={onKeyDown}
      >
        {width > 0 && (
          <svg width={width} height={height} aria-hidden="true">
            <defs>
              {/* Strong at both ends and clear at zero, so gains and losses are tinted alike. */}
              <linearGradient id={fade} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1={TOP} y2={height - BOTTOM} style={{ color: series.find((s) => s.area)?.color }}>
                <stop offset="0" stopOpacity=".34" stopColor="currentColor" />
                <stop offset={(plot.lines[0].base - TOP) / (height - TOP - BOTTOM)} stopOpacity=".03" stopColor="currentColor" />
                <stop offset="1" stopOpacity=".34" stopColor="currentColor" />
              </linearGradient>
            </defs>
            {plot.ticks.map((t) => (
              <g key={t.y}>
                <line x1="0" x2={plot.right} y1={Math.round(t.y) + 0.5} y2={Math.round(t.y) + 0.5} className="ch-gridline" data-zero={(zero && t.zero) || undefined} />
                <text x={width} y={t.y + 4} textAnchor="end" className="ch-tick">
                  {t.name}
                </text>
              </g>
            ))}
            <g className="ch-line-draw">
              {series.map((s, i) => s.area && <path key={s.label} d={plot.lines[i].area} fill={`url(#${fade})`} />)}
              {[...series.keys()].reverse().map((i) => (
                <path key={series[i].label} d={plot.lines[i].path} className="ch-line-path" data-dotted={series[i].dotted || undefined} stroke={series[i].color} />
              ))}
            </g>
            <text x="2" y={height - 5} className="ch-tick">
              {formatX(xs[0])}
            </text>
            <text x={plot.right - 4} y={height - 5} textAnchor="end" className="ch-tick">
              {formatX(xs[count - 1])}
            </text>
            {picked !== null && <line x1={plot.screenX[at]} x2={plot.screenX[at]} y1={TOP} y2={height - BOTTOM} className="ch-crosshair" />}
            {series.map((s, i) => Number.isFinite(s.values[at]) && <circle key={s.label} cx={plot.lines[i].points[at].x} cy={plot.lines[i].points[at].y} r="4.5" fill={s.color} className="ch-dot" />)}
          </svg>
        )}
      </div>
      <span className="sr-only" role="status">
        {spoken && picked !== null ? readout : ''}
      </span>
    </figure>
  );
}
